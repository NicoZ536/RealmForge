import { describe, expect, it } from 'vitest';
import { AGES } from '../../src/game/data/ages';
import { BUILDINGS } from '../../src/game/data/buildings';
import { RESOURCE_IDS, RESOURCE_MAP } from '../../src/game/data/resources';
import { TECHS } from '../../src/game/data/techs';
import { touch } from '../../src/game/engine/derived';
import { capacity } from '../../src/game/engine/resources';
import { setSignalSink } from '../../src/game/engine/signals';
import { offlineCapSeconds, simulate, tick } from '../../src/game/engine/simulate';
import { createGame } from '../../src/game/engine/state';
import { buildBlocker, findSpot, placeBuilding, upgradeBuilding } from '../../src/game/systems/buildings';
import { assignFree, popCap } from '../../src/game/systems/population';
import { startResearch } from '../../src/game/systems/research';
import type { AgeIndex, GameSignal, GameState, RegionId } from '../../src/game/types';
import { parseState } from '../../src/services/storage';
import { captureBefore, compileReport, runSlice } from '../../src/store/offline';

const HOUR = 3600;
const copy = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState;
const fill = (state: GameState) => { for (const id of RESOURCE_IDS) state.resources[id] = Math.max(state.resources[id], capacity(state, id)); };

/** Ein belebtes Reich mit laufenden Bauten, Forschung, Militär, Handel und offenen Regionen. */
function realm(age: AgeIndex, seed: number): GameState {
  const state = createGame({ kingdomName: 'Prüfreich', rulerName: 'Test', seed, now: 1_760_000_000_000 });
  state.age = age;
  state.level = 5 + age * 7;
  state.research.done = TECHS.filter((t) => t.age < age).map((t) => t.id);
  for (const id of ['dark_forest', 'mountains', 'fertile_plains', 'coast'] as RegionId[]) state.regions[id].status = age >= 3 ? 'claimed' : 'unknown';
  touch(state);
  for (const type of ['warehouse', 'farm', 'well', 'lumberjack', 'woodhouse', 'stonehouse', 'library', 'market', ...BUILDINGS.map((b) => b.id)] as const) {
    const def = BUILDINGS.find((b) => b.id === type);
    if (!def || def.category === 'decor' || def.category === 'regional' || type === 'wonder') continue;
    for (const id of RESOURCE_IDS) state.resources[id] = 1e7;
    if (buildBlocker(state, type)) continue;
    const spot = findSpot(state, type, 20, 20);
    if (!spot) continue;
    placeBuilding(state, type, spot.x, spot.y);
    const built = state.buildings.at(-1);
    if (!built) continue;
    Object.assign(built, { level: Math.min(def.maxLevel, 1 + age), buildLeft: 0, buildTotal: 0, paid: null, status: 'idle' });
    touch(state);
  }
  state.population.total = popCap(state);
  touch(state);
  assignFree(state);
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id) * 0.4;
  for (const b of state.buildings.slice(0, 4)) {
    fill(state);
    upgradeBuilding(state, b.uid);
  }
  for (const tech of TECHS) {
    fill(state);
    startResearch(state, tech.id);
  }
  return state;
}

describe('Nachlauf', () => {
  for (const age of [0, 2, 4, 6] as AgeIndex[]) {
    it(`ergibt im Zeitalter „${AGES[age]?.name}“ exakt dasselbe wie aktives Spiel`, () => {
      const start = realm(age, 11 + age);
      const live = copy(start), offline = copy(start), sliced = copy(start), reloaded = copy(start);
      const seconds = 2 * HOUR;

      for (let i = 0; i < seconds; i++) tick(live);
      simulate(offline, seconds);
      expect(offline).toEqual(live);

      // In Häppchen wechselnder Größe, wie sie unterschiedlich schnelle Geräte erzeugen.
      let done = 0, clock = 0, slices = 0;
      while (done < seconds) {
        const budget = 1 + ((slices * 37) % 90);
        done += runSlice(sliced, seconds - done, budget, () => undefined, () => clock++);
        slices++;
      }
      expect(done).toBe(seconds);
      expect(slices).toBeGreaterThan(10);
      expect(sliced).toEqual(live);

      // Unterwegs gesichert, geprüft und neu geladen: keine Abweichung, keine Reparatur.
      let current = reloaded;
      for (const part of [977, 2600, seconds - 3577]) {
        simulate(current, part);
        const loaded = parseState(JSON.stringify(current));
        expect(loaded.repairs).toEqual([]);
        current = loaded.state;
      }
      expect(current).toEqual(copy(live));
    });
  }

  it('bewältigt die volle Abwesenheit eines großen Reichs zügig und ohne ungültige Werte', () => {
    const state = realm(6, 3);
    const cap = offlineCapSeconds(state);
    expect(cap).toBeGreaterThanOrEqual(8 * HOUR);
    const from = performance.now();
    simulate(state, 8 * HOUR);
    const ms = performance.now() - from;
    console.info(`8 h im Goldenen Zeitalter: ${Math.round(ms)} ms, ${state.buildings.length} Gebäude`);
    expect(ms).toBeLessThan(15_000);
    for (const id of RESOURCE_IDS) {
      expect(Number.isFinite(state.resources[id])).toBe(true);
      expect(state.resources[id]).toBeGreaterThanOrEqual(0);
    }
    expect(parseState(JSON.stringify(state)).repairs).toEqual([]);
  });
});

describe('Bericht', () => {
  it('fasst Veränderungen und Signale vollständig zusammen', () => {
    const state = realm(3, 5);
    for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id) * 0.3;
    const before = captureBefore(state), old = copy(state);
    const signals: GameSignal[] = [];
    const seconds = runSlice(state, 3 * HOUR, 1e9, (s) => signals.push(s));
    const report = compileReport(before, state, signals, { seconds, away: seconds, capped: false }, (res) => RESOURCE_MAP[res].baseValue);
    expect(report.seconds).toBe(3 * HOUR);
    const balance = [...report.gains, ...report.losses.map((l) => ({ ...l, amount: -l.amount }))];
    for (const { res, amount } of balance) expect(amount).toBeCloseTo(state.resources[res] - old.resources[res], 6);
    expect(report.buildings.length).toBeGreaterThan(0);
    for (const b of report.buildings) expect(state.buildings.find((x) => x.uid === b.uid)?.level).toBe(b.level);
    expect(report.research).toEqual(state.research.done.slice(old.research.done.length));
    expect(report.population).toEqual({ from: old.population.total, to: state.population.total });
    expect(report.level.to).toBe(state.level);
    for (const event of report.events) expect(state.events.pending.some((p) => p.uid === event.uid)).toBe(true);
    for (const id of report.battles) expect(state.military.reports.some((r) => r.id === id)).toBe(true);
    for (const res of report.storageFull) expect(state.resources[res]).toBeGreaterThanOrEqual(capacity(state, res) - 0.5);
  });

  it('gibt nach dem Nachlauf den vorherigen Signalempfänger zurück', () => {
    const state = realm(0, 2);
    const live: GameSignal[] = [];
    const sink = (s: GameSignal) => { live.push(s); };
    setSignalSink(sink);
    runSlice(state, 500, 1e9, () => undefined);
    expect(live).toEqual([]);
    expect(setSignalSink(null)).toBe(sink);
  });
});
