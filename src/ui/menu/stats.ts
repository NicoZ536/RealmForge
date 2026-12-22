/** Zähler des Reichs in lesbaren Gruppen. Unbekannte und interne Zähler (questReady.*, diplomacy.*) erscheinen nie. */
import { GATHERS } from '../../game/data/gathering';
import { RESOURCE_IDS } from '../../game/data/resources';
import type { GameState, ResourceId } from '../../game/types';

export type Scope = 'dynasty' | 'all';
export interface StatRow { key: string; label: string; value: number }
export interface StatGroup { id: string; title: string; icon: string; rows: StatRow[] }
export interface GoodsRow { res: ResourceId; made: number; used: number; gathered: number }

const GROUPS: readonly { id: string; title: string; icon: string; rows: readonly (readonly [key: string, label: string])[] }[] = [
  { id: 'hands', title: 'Eigenhändig', icon: 'gather:wood', rows: [
    ['taps', 'Handgriffe beim Sammeln'], ['rushes', 'Fleißräusche'], ['toolUpgrades', 'Werkzeuge verbessert'], ['helped', 'Handgriffe auf Baustellen'], ['cheered', 'Arbeiter angefeuert'],
  ] },
  { id: 'build', title: 'Bauwesen', icon: 'ui:hammer', rows: [['built', 'Gebäude errichtet'], ['upgraded', 'Ausbauten'], ['roads', 'Fernstraßen ausgebaut'], ['outposts', 'Außenposten ausgebaut'], ['wonderStages', 'Etappen an Weltwundern'], ['glory', 'Ruhmesprojekte']] },
  { id: 'people', title: 'Volk', icon: 'ui:population', rows: [['immigrants', 'Zugezogen'], ['trained', 'Schulungen'], ['festivals', 'Feste gefeiert'], ['events', 'Entscheidungen getroffen']] },
  { id: 'tasks', title: 'Aufgaben und Wissen', icon: 'ui:quest', rows: [['questsDone', 'Aufgaben erfüllt'], ['dailyDone', 'davon Tagesaufgaben'], ['weeklyDone', 'davon Wochenaufgaben'], ['researched', 'Forschungen abgeschlossen']] },
  { id: 'trade', title: 'Handel und Kasse', icon: 'ui:coins', rows: [
    ['taxes', 'Gold aus Steuern'], ['traded.gold', 'Gold im Handel bewegt'], ['spent.gold', 'Gold ausgegeben'], ['sold.count', 'Waren verkauft'], ['bought.count', 'Waren gekauft'],
    ['merchantDeals', 'Geschäfte mit Händlern'], ['contracts', 'Aufträge erfüllt'], ['routesRun', 'Fahrten der Karawanen'],
  ] },
  { id: 'world', title: 'Entdeckungen', icon: 'nav:map', rows: [['explored', 'Regionen erkundet'], ['claimed', 'Regionen erschlossen'], ['challenges', 'Herausforderungen gemeistert']] },
  { id: 'war', title: 'Heer', icon: 'ui:sword', rows: [
    ['recruited', 'Truppen ausgebildet'], ['equipment', 'Ausrüstung verbessert'], ['expeditions', 'Expeditionen'], ['victories', 'davon siegreich'], ['raidsRepelled', 'Überfälle abgewehrt'], ['raidsLost', 'Überfälle erlitten'],
  ] },
  { id: 'courts', title: 'Diplomatie', icon: 'ui:treaty', rows: [
    ['kingdomsMet', 'Fremde Reiche getroffen'], ['gifts', 'Geschenke überreicht'], ['missions', 'Gesandtschaften'], ['treaties', 'Verträge geschlossen'], ['alliances', 'Bündnisse geschlossen'],
    ['conflicts', 'Konflikte'], ['conflicts.won', 'davon gewonnen'], ['conflicts.lost', 'davon verloren'], ['conflicts.paid', 'davon mit Tribut beigelegt'],
  ] },
];

const reader = (state: GameState, scope: Scope) => (key: string): number =>
  Math.floor((state.counters[key] ?? 0) + (scope === 'all' ? state.lifetime[key] ?? 0 : 0) + 1e-6);

/** Nur Gruppen und Zeilen, zu denen es schon etwas zu erzählen gibt. */
export function statGroups(state: GameState, scope: Scope): StatGroup[] {
  const read = reader(state, scope);
  return GROUPS.map((g) => ({ ...g, rows: g.rows.map(([key, label]) => ({ key, label, value: read(key) })).filter((r) => r.value > 0) })).filter((g) => g.rows.length > 0);
}

/** Warenbilanz in fester Reihenfolge der Waren. */
export function goodsStats(state: GameState, scope: Scope): GoodsRow[] {
  const read = reader(state, scope);
  return RESOURCE_IDS.map((res) => {
    const gather = GATHERS.find((g) => g.resource === res);
    return { res, made: read(`produced.${res}`), used: read(`consumed.${res}`), gathered: gather ? read(`gathered.${gather.id}`) : 0 };
  }).filter((r) => r.made + r.used + r.gathered > 0);
}

export const playedSeconds = (state: GameState, scope: Scope): number => state.time + (scope === 'all' ? state.lifetime.playtime ?? 0 : 0);
