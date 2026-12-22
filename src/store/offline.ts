/**
 * Nachlauf nach einer Abwesenheit: dieselben tick()-Schritte wie im aktiven Spiel, in kurze Häppchen
 * zerlegt, dazu ein Bericht aus Vorher-Nachher-Vergleich und gesammelten Signalen.
 */
import { EVENT_MAP } from '../game/data/events';
import { RESOURCE_IDS } from '../game/data/resources';
import { capacity } from '../game/engine/resources';
import { setSignalSink } from '../game/engine/signals';
import { tick } from '../game/engine/simulate';
import type { BuildingTypeId, GameSignal, GameState, ResourceId } from '../game/types';

/**
 * Dauer eines Häppchens in Millisekunden. Auf jedes folgt ein Bild: 28 ms füllen zwei Bildtakte und lassen Zeit zum
 * Zeichnen. Kürzere Häppchen verschenken den Rest des Takts und verlängern das Warten nach langer Abwesenheit.
 */
export const SLICE_MS = 28;

/**
 * Simuliert bis zu `steps` Schritte, höchstens aber `budgetMs` lang, und sammelt deren Signale.
 * Rückgabe: ausgeführte Schritte (mindestens einer, falls steps > 0).
 */
export function runSlice(state: GameState, steps: number, budgetMs: number, collect: (signal: GameSignal) => void, clock: () => number = () => performance.now(), step: (state: GameState) => void = tick): number {
  const previous = setSignalSink(collect);
  const end = clock() + budgetMs;
  let done = 0;
  try {
    while (done < steps) {
      step(state);
      done++;
      if (done % 8 === 0 && clock() >= end) break;
    }
  } finally {
    setSignalSink(previous);
  }
  return done;
}

export interface OfflineReport {
  /** Simulierte Sekunden. */
  seconds: number;
  /** Tatsächliche Abwesenheit in Sekunden. */
  away: number;
  /** Wahr, wenn die Obergrenze einen Teil der Abwesenheit abgeschnitten hat. */
  capped: boolean;
  /** Zuwächse und Rückgänge der Bestände, größter Goldwert zuerst; Mengen immer positiv. */
  gains: { res: ResourceId; amount: number }[];
  losses: { res: ResourceId; amount: number }[];
  /** Fertige Neubauten und Ausbauten (je Gebäude die erreichte Stufe). */
  buildings: { uid: number; type: BuildingTypeId; level: number; isNew: boolean }[];
  /** Abgeschlossene Forschungen (Technologie-IDs). */
  research: string[];
  level: { from: number; to: number };
  population: { from: number; to: number };
  happiness: { from: number; to: number };
  /** Ereignisse, die noch auf eine Entscheidung warten und in dieser Zeit eintrafen. */
  events: { uid: number; event: string }[];
  /** IDs der Kampfberichte in state.military.reports. */
  battles: number[];
  /** Aufgaben, deren Belohnung bereitliegt. */
  questsReady: string[];
  /** Sonstige Meldungen (Diplomatie, Händler …), ohne Wiederholungen. */
  notices: { text: string; tone: 'good' | 'bad' | 'neutral'; icon?: string }[];
  /** Waren, deren Lager jetzt voll ist. */
  storageFull: ResourceId[];
}

export interface Before {
  resources: Record<ResourceId, number>;
  buildings: Map<number, number>;
  level: number;
  population: number;
  happiness: number;
}

export const captureBefore = (state: GameState): Before => ({
  resources: { ...state.resources },
  buildings: new Map(state.buildings.map((b) => [b.uid, b.level])),
  level: state.level,
  population: state.population.total,
  happiness: state.population.happiness,
});

const NOTICE_LIMIT = 8;

export function compileReport(before: Before, state: GameState, signals: readonly GameSignal[], time: { seconds: number; away: number; capped: boolean }, value: (res: ResourceId) => number): OfflineReport {
  const change = RESOURCE_IDS.map((res) => ({ res, amount: state.resources[res] - before.resources[res] }))
    .filter((c) => Math.abs(c.amount) >= 0.5)
    .sort((a, b) => Math.abs(b.amount) * value(b.res) - Math.abs(a.amount) * value(a.res));
  const buildings: OfflineReport['buildings'] = [];
  for (const b of state.buildings) {
    const old = before.buildings.get(b.uid) ?? 0;
    if (b.level > old) buildings.push({ uid: b.uid, type: b.type, level: b.level, isNew: old === 0 });
  }
  const report: OfflineReport = {
    ...time,
    gains: change.filter((c) => c.amount > 0),
    losses: change.filter((c) => c.amount < 0).map((c) => ({ res: c.res, amount: -c.amount })),
    buildings, research: [], events: [], battles: [], questsReady: [], notices: [],
    level: { from: before.level, to: state.level },
    population: { from: before.population, to: state.population.total },
    happiness: { from: Math.round(before.happiness), to: Math.round(state.population.happiness) },
    storageFull: RESOURCE_IDS.filter((res) => state.seen[res] && capacity(state, res) > 0 && state.resources[res] >= capacity(state, res) - 0.5),
  };
  const known = new Set<string>();
  for (const s of signals) {
    switch (s.type) {
      case 'researchDone': report.research.push(s.tech); break;
      case 'questReady': if (!report.questsReady.includes(s.quest)) report.questsReady.push(s.quest); break;
      case 'battle': if (state.military.reports.some((r) => r.id === s.report)) report.battles.push(s.report); break;
      case 'event': {
        const pending = state.events.pending.find((p) => p.uid === s.uid);
        if (pending && EVENT_MAP[pending.event]) report.events.push({ uid: pending.uid, event: pending.event });
        break;
      }
      case 'notice':
        if (known.has(s.text) || report.notices.length >= NOTICE_LIMIT) break;
        known.add(s.text);
        report.notices.push({ text: s.text, tone: s.tone, ...(s.icon ? { icon: s.icon } : {}) });
        break;
      default:
    }
  }
  return report;
}
