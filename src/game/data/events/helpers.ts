import type { BuildingTypeId, Cost, EventChoice, EventOutcome, KingdomId, Requirement, ResourceId } from '../../types';

/** Gewinn: Produktionsminuten, mindestens aber die Festmenge (wächst mit dem Zeitalter). */
export const plus = (res: ResourceId, minutes: number, amount: number): EventOutcome => ({ kind: 'resource', res, minutes, amount });
/** Gewinn als Festmenge. */
export const gift = (res: ResourceId, amount: number): EventOutcome => ({ kind: 'resource', res, amount });
/** Verlust als Anteil des Bestands. */
export const lose = (res: ResourceId, percent: number): EventOutcome => ({ kind: 'resource', res, percent: -percent });
/** Zeitlich begrenzte Wirkung; Dauer in Minuten. */
export const boon = (name: string, minutes: number, ...effects: [string, number][]): EventOutcome =>
  ({ kind: 'effect', name, duration: minutes * 60, effects: effects.map(([mod, add]) => ({ mod, add })) });
export const mood = (amount: number): EventOutcome => ({ kind: 'happiness', amount });
export const people = (amount: number): EventOutcome => ({ kind: 'population', amount });
export const wisdom = (amount: number): EventOutcome => ({ kind: 'xp', amount });
export const favor = (kingdom: KingdomId | 'random', amount: number): EventOutcome => ({ kind: 'relation', kingdom, amount });
export const market = (res: ResourceId, demand: number): EventOutcome => ({ kind: 'marketShift', res, demand });

export const has = (building: BuildingTypeId, min = 1): Requirement => ({ metric: `building.count.${building}`, min });
export const at = (metric: string, min: number): Requirement => ({ metric, min });

/** Sichere Wahl. */
export const act = (label: string, result: string, outcomes: EventOutcome[], cost?: Cost, requires?: Requirement[]): EventChoice =>
  ({ label, result, outcomes, ...(cost ? { cost } : {}), ...(requires ? { requires } : {}) });
/** Wagnis mit Erfolgschance. */
export const dare = (
  label: string, chance: number, result: string, outcomes: EventOutcome[], failResult: string, failOutcomes: EventOutcome[],
  cost?: Cost, requires?: Requirement[],
): EventChoice => ({ label, chance, result, outcomes, failResult, failOutcomes, ...(cost ? { cost } : {}), ...(requires ? { requires } : {}) });
