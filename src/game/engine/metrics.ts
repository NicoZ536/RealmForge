import { AGES } from '../data/ages';
import { BUILDING_MAP } from '../data/buildings';
import { KINGDOM_MAP } from '../data/kingdoms';
import { REGION_MAP } from '../data/regions';
import { RESOURCE_MAP } from '../data/resources';
import { TECH_MAP } from '../data/techs';
import { WONDER_MAP } from '../data/wonders';
import type { BuildingTypeId, GameState, KingdomId, MetricKey, RegionId, Requirement, ResourceId, WonderId } from '../types';
import { armyPower, troopCount } from '../systems/military';
import { derived } from './derived';

const REGION_VALUE = { unknown: 0, exploring: 0, discovered: 1, claimed: 2 } as const;

/** Liest eine Kennzahl; unbekannte Schlüssel lösen einen Fehler aus, damit Tippfehler in Daten auffallen. */
export function getMetric(state: GameState, key: MetricKey): number {
  switch (key) {
    case 'age': return state.age;
    case 'level': return state.level;
    case 'pop': return state.population.total;
    case 'popCap': return derived(state).popCap;
    case 'happiness': return Math.round(state.population.happiness);
    case 'security': return Math.round(derived(state).security);
    case 'gold': return state.resources.gold;
    case 'building.total': return state.buildings.filter((b) => b.level > 0 && BUILDING_MAP[b.type].category !== 'decor').length;
    case 'tech.total': return state.research.done.length;
    case 'region.claimed': return Object.entries(state.regions).filter(([id, r]) => id !== 'green_valley' && r.status === 'claimed').length;
    case 'kingdom.treaties': return Object.values(state.kingdoms).filter((k) => k.treaty).length;
    case 'kingdom.alliances': return Object.values(state.kingdoms).filter((k) => k.alliance).length;
    case 'army.power': return Math.round(armyPower(state));
    case 'army.size': return troopCount(state);
    case 'wonder.stages': return Object.values(state.wonders).reduce((s, w) => s + w.stage, 0);
    case 'prestige.count': return state.prestige.count;
    case 'prestige.points': return state.prestige.totalPoints;
    default:
  }
  const rest = (prefix: string) => (key.startsWith(prefix) ? key.slice(prefix.length) : null);
  let id: string | null;
  if ((id = rest('res.')) && id in RESOURCE_MAP) return state.resources[id as ResourceId];
  if ((id = rest('building.count.')) && id in BUILDING_MAP) return state.buildings.filter((b) => b.type === id && b.level > 0).length;
  if ((id = rest('building.level.')) && id in BUILDING_MAP) return state.buildings.reduce((m, b) => (b.type === id ? Math.max(m, b.level) : m), 0);
  if ((id = rest('tech.')) && id in TECH_MAP) return state.research.done.includes(id) ? 1 : 0;
  if ((id = rest('region.outpost.')) && id in REGION_MAP) return state.regions[id as RegionId].outpost;
  if ((id = rest('region.challenge.')) && id in REGION_MAP) return state.regions[id as RegionId].challengeDone ? 1 : 0;
  if ((id = rest('region.')) && id in REGION_MAP) return REGION_VALUE[state.regions[id as RegionId].status];
  if ((id = rest('kingdom.relation.')) && id in KINGDOM_MAP) return state.kingdoms[id as KingdomId].relation;
  if ((id = rest('wonder.')) && id in WONDER_MAP) return state.wonders[id as WonderId].stage;
  if ((id = rest('counter.'))) return state.counters[id] ?? 0;
  if ((id = rest('lifetime.'))) return (state.lifetime[id] ?? 0) + (state.counters[id] ?? 0);
  throw new Error(`Unbekannte Kennzahl: ${key}`);
}

export const meets = (state: GameState, r: Requirement): boolean => getMetric(state, r.metric) >= r.min;
export const unmetRequirements = (state: GameState, list: readonly Requirement[] | undefined): Requirement[] =>
  (list ?? []).filter((r) => !meets(state, r));

/** Deutscher Anzeigetext einer Bedingung. */
export function requirementText(r: Requirement): string {
  if (r.label) return r.label;
  const { metric: key, min } = r;
  const n = min.toLocaleString('de-DE');
  const simple: Record<string, string> = {
    age: `Zeitalter: ${AGES[min]?.name ?? min}`, level: `Königreichslevel ${n}`, pop: `${n} Einwohner`, popCap: `Wohnraum für ${n}`,
    happiness: `Zufriedenheit ${n}`, security: `Sicherheit ${n}`, gold: `${n} Gold`, 'building.total': `${n} Gebäude`,
    'tech.total': min === 1 ? '1 Technologie' : `${n} Technologien`, 'region.claimed': min === 1 ? '1 erschlossene Region' : `${n} erschlossene Regionen`,
    'kingdom.treaties': min === 1 ? '1 Handelsvertrag' : `${n} Handelsverträge`, 'kingdom.alliances': min === 1 ? '1 Bündnis' : `${n} Bündnisse`, 'army.power': `Heeresstärke ${n}`,
    'army.size': min === 1 ? '1 Soldat' : `${n} Soldaten`, 'wonder.stages': min === 1 ? '1 Weltwunder-Etappe' : `${n} Weltwunder-Etappen`, 'prestige.count': `${n} Dynastiewechsel`,
    'prestige.points': `${n} Vermächtnispunkte`, 'counter.traded.gold': `${n} Gold Handelsumsatz`,
  };
  if (simple[key]) return simple[key];
  const parts = key.split('.');
  const id = parts[parts.length - 1] ?? '';
  if (key.startsWith('res.')) return `${n} ${RESOURCE_MAP[id as ResourceId].name}`;
  if (key.startsWith('building.count.')) return min === 1 ? BUILDING_MAP[id as BuildingTypeId].name : `${n}× ${BUILDING_MAP[id as BuildingTypeId].name}`;
  if (key.startsWith('building.level.')) return `${BUILDING_MAP[id as BuildingTypeId].name} Stufe ${n}`;
  if (key.startsWith('tech.')) return `Forschung „${TECH_MAP[id]?.name ?? id}“`;
  if (key.startsWith('region.outpost.')) return `Außenposten Stufe ${n}: ${REGION_MAP[id as RegionId].name}`;
  if (key.startsWith('region.challenge.')) return `Herausforderung: ${REGION_MAP[id as RegionId].challenge.name}`;
  if (key.startsWith('region.')) return `${REGION_MAP[id as RegionId].name} ${min >= 2 ? 'erschlossen' : 'entdeckt'}`;
  if (key.startsWith('kingdom.relation.')) return `Beziehung ${n} zu ${KINGDOM_MAP[id as KingdomId].name}`;
  if (key.startsWith('wonder.')) return `${WONDER_MAP[id as WonderId].name}: ${n} ${min === 1 ? 'Etappe' : 'Etappen'}`;
  if (key.startsWith('counter.produced.')) return `${n} ${RESOURCE_MAP[id as ResourceId].name} hergestellt`;
  return `${key}: ${n}`;
}
