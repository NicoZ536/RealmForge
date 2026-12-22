/** Ableitungen aus dem Spielstand für Karte, Diplomatie und Militär – bis auf `markReportRead` rein lesend. */
import { RAID, REGION } from '../../game/data/balance-world';
import { KINGDOM_IDS } from '../../game/data/kingdoms';
import { HOME_REGION, REGION_IDS, REGION_MAP } from '../../game/data/regions';
import { EXPEDITIONS, TROOP_IDS } from '../../game/data/troops';
import { meets, requirementText } from '../../game/engine/metrics';
import { battlePreview, expeditionLock, troopStats, type Squad } from '../../game/systems/military';
import { currentExploration } from '../../game/systems/regions';
import type { ActionResult, BattleReport, ExpeditionDef, GameState, KingdomId, RegionId, Requirement, TroopId } from '../../game/types';
import { routePath, routeTo, type MapView, type RegionView, type Spot } from './worldmap';

// ───────────────────────────── Bedingungen ─────────────────────────────

export interface Need { text: string; met: boolean }
export const needs = (state: GameState, list: readonly Requirement[] | undefined): Need[] =>
  (list ?? []).map((r) => ({ text: requirementText(r), met: meets(state, r) }));

/** Alles, was vor einer Erkundung erfüllt sein muss (ohne Kosten). */
export function exploreNeeds(state: GameState, id: RegionId): Need[] {
  const def = REGION_MAP[id];
  const open = def.links.filter((l) => state.regions[l].status === 'claimed');
  const list = needs(state, [...(def.age > 0 ? [{ metric: 'age', min: def.age }] : []), ...def.requires]);
  const names = def.links.map((l) => REGION_MAP[l].name);
  list.push({ met: open.length > 0, text: open.length > 0 ? `Zugang über ${REGION_MAP[open[0]!].name}` : `Zugang über ${names.join(' oder ')} erschließen` });
  return list;
}

// ───────────────────────────── Weltkarte ─────────────────────────────

/** Lage einer Region aus Sicht des Spielers. `open`: Kundschafter könnten aufbrechen. */
export type RegionPhase = 'home' | 'locked' | 'open' | 'exploring' | 'discovered' | 'claimed';
export function regionPhase(state: GameState, id: RegionId): RegionPhase {
  if (id === HOME_REGION) return 'home';
  const { status } = state.regions[id];
  if (status !== 'unknown') return status;
  return exploreNeeds(state, id).every((n) => n.met) ? 'open' : 'locked';
}

const STEPS = 10;
export function mapView(state: GameState): MapView {
  const running = currentExploration(state);
  const regions = {} as Record<RegionId, RegionView>;
  for (const id of REGION_IDS) {
    const r = state.regions[id];
    regions[id] = {
      status: r.status, road: r.road, outpost: r.outpost,
      progress: running?.region === id ? Math.floor(running.progress * STEPS) / STEPS : 0,
      buildings: state.buildings.filter((b) => b.region === id && b.level > 0).length,
    };
  }
  const kingdoms = {} as Record<KingdomId, boolean>;
  for (const id of KINGDOM_IDS) kingdoms[id] = state.kingdoms[id].discovered;
  return { regions, kingdoms, age: state.age };
}
/** Ändert sich genau dann, wenn die Karte neu gemalt werden muss. */
export const viewKey = (v: MapView): string =>
  `${v.age}|${REGION_IDS.map((id) => Object.values(v.regions[id]).join(',')).join(';')}|${KINGDOM_IDS.map((id) => (v.kingdoms[id] ? 1 : 0)).join('')}`;

export interface Journey { path: Spot[]; progress: number; target: RegionId }
const reachable = (state: GameState) => (id: RegionId): boolean => state.regions[id].status === 'claimed';

/** Weg des ausgesandten Heeres von der Heimat zum Einsatzort. */
export function armyJourney(state: GameState): Journey | null {
  const run = state.military.expedition;
  const def = run && EXPEDITIONS.find((e) => e.id === run.id);
  if (!run || !def) return null;
  const progress = 1 - run.left / Math.max(1, run.total);
  if (def.region !== HOME_REGION) return { path: routePath(routeTo(HOME_REGION, def.region, reachable(state))), progress, target: def.region };
  // Einsatz im eigenen Tal: eine kurze Runde vor den Toren
  const { x, y } = REGION_MAP[HOME_REGION].map;
  return { path: Array.from({ length: 24 }, (_, i) => ({ x: x - (i / 23) * 11, y: y + 2 + Math.sin(i / 6) * 1.6 })), progress, target: HOME_REGION };
}
/** Weg der Kundschafter ab der nächsten erschlossenen Nachbarregion. */
export function scoutJourney(state: GameState): (Journey & { secondsLeft: number }) | null {
  const run = currentExploration(state);
  if (!run) return null;
  const from = REGION_MAP[run.region].links.find((l) => state.regions[l].status === 'claimed') ?? HOME_REGION;
  return { path: routePath([from, run.region]), progress: run.progress, target: run.region, secondsLeft: run.secondsLeft };
}

// ───────────────────────────── Truppen ─────────────────────────────

export const squadSize = (squad: Squad): number => TROOP_IDS.reduce((sum, id) => sum + (squad[id] ?? 0), 0);

/** Kleinste gleichmäßige Auswahl mit sicherem Sieg; sonst alles, was in der Kaserne steht. */
export function suggestSquad(state: GameState, expedition: string): Squad {
  const have = state.military.troops;
  const share = (f: number): Squad => Object.fromEntries(TROOP_IDS.filter((id) => have[id] > 0).map((id) => [id, Math.ceil(have[id] * f)]));
  const wins = (f: number) => battlePreview(state, expedition, share(f)).chance >= 1;
  if (!wins(1)) return share(1);
  let low = 0, high = 1;
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    if (wins(mid)) high = mid; else low = mid;
  }
  return share(high);
}

/** Verteidigungswert, den eine Auswahl der Heimat entzieht (gleiche Gewichtung wie bei Überfällen). */
export function defenseOf(state: GameState, squad: Squad): number {
  return TROOP_IDS.reduce((sum, id) => {
    const n = squad[id] ?? 0;
    if (n <= 0) return sum;
    const { attack, defense } = troopStats(state, id);
    return sum + n * (defense * RAID.defenseFactor + attack * RAID.attackFactor);
  }, 0);
}

export interface Campaign { def: ExpeditionDef; lock: string | null; won: number }
/** Einsätze in sinnvoller Reihenfolge: verfügbare zuerst, dann gesperrte; abgeschlossene einmalige am Schluss. */
export function campaigns(state: GameState): { open: Campaign[]; locked: Campaign[]; done: Campaign[] } {
  const open: Campaign[] = [], locked: Campaign[] = [], done: Campaign[] = [];
  for (const def of EXPEDITIONS) {
    const won = state.military.expeditionsDone[def.id] ?? 0, entry = { def, won, lock: expeditionLock(state, def.id) };
    (entry.lock === null ? open : !def.repeatable && won > 0 ? done : locked).push(entry);
  }
  return { open: open.toReversed(), locked, done };
}

// ───────────────────────────── Berichte ─────────────────────────────

/** Einsatz zu einem Bericht; null bei Überfällen auf die Heimat. */
export const expeditionOf = (report: BattleReport): ExpeditionDef | null => EXPEDITIONS.find((e) => e.name === report.title) ?? null;

/** Bis zu `limit` Figuren im Verhältnis der Kampfkraft einer Truppe; jede vorhandene Gattung ist vertreten. */
export function lineup(squad: Squad, limit: number): TroopId[] {
  const present = TROOP_IDS.filter((id) => (squad[id] ?? 0) > 0), total = squadSize(squad);
  if (total <= limit) return present.flatMap((id) => Array.from({ length: squad[id] ?? 0 }, () => id));
  const out: TroopId[] = [...present];
  while (out.length < limit) {
    const next = present.reduce((best, id) => {
      const gap = (n: TroopId) => (squad[n] ?? 0) / total - out.filter((o) => o === n).length / limit;
      return gap(id) > gap(best) ? id : best;
    });
    out.push(next);
  }
  return out.sort((a, b) => TROOP_IDS.indexOf(a) - TROOP_IDS.indexOf(b)).slice(0, limit);
}

/** Aufstellung beider Seiten für das Schlachtbild. */
export function battleSides(state: GameState, report: BattleReport): { us: Squad; foe: Squad; region: RegionId; raid: boolean } {
  const def = expeditionOf(report);
  const us: Squad = {};
  for (const id of TROOP_IDS) {
    const n = state.military.troops[id] + (report.losses[id] ?? 0);
    if (n > 0) us[id] = n;
  }
  // Ohne Truppen daheim stellt sich die Dorfwache den Räubern.
  if (squadSize(us) === 0) us.militia = 4;
  return { us, foe: def?.enemy ?? { militia: 4, archer: 2 }, region: def?.region ?? HOME_REGION, raid: !def };
}

/** Markiert genau einen Bericht als gelesen. */
export function markReportRead(state: GameState, id: number): ActionResult {
  const report = state.military.reports.find((r) => r.id === id);
  if (report) report.read = true;
  return { ok: true, value: undefined };
}

/** Ertrag der Regionalgebäude je Ausbaustufe von Straße und Außenposten. */
export const ROAD_STEP = REGION.roadBonus;
export const OUTPOST_STEP = REGION.outpostBonus;

/** Stufe der besten fertigen Kaserne; 0 = keine. */
export const barracksLevel = (state: GameState): number => state.buildings.reduce((top, b) => (b.type === 'barracks' ? Math.max(top, b.level) : top), 0);

// ───────────────────────────── Wappenfarben ─────────────────────────────

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (rgb: readonly number[]): number => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Kontrastverhältnis zweier Farben (#rrggbb) nach WCAG. */
export function contrast(a: string, b: string): number {
  const x = luminance(channels(a)), y = luminance(channels(b));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Hinweisfarbe auf Wappenbändern (.labelAlert); die dunkelste Schrift dort. */
export const BAND_INK = '#ffe0a0';
/** Wappenfarbe als Schriftband: so weit abgedunkelt, dass helle Schrift darauf gut lesbar ist. */
export function bandTone(crest: string): string {
  let rgb = channels(crest), tone = crest;
  while (contrast(tone, BAND_INK) < 4.5) {
    rgb = rgb.map((v) => v * 0.97);
    tone = `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  }
  return tone;
}
