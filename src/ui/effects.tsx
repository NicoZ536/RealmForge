import { BUILDING_CATEGORY_NAMES, BUILDING_MAP } from '../game/data/buildings';
import { GATHER_MAP } from '../game/data/gathering';
import { PROFESSION_MAP } from '../game/data/professions';
import { CATEGORY_NAMES, RESOURCE_MAP } from '../game/data/resources';
import type { BuildingCategory, BuildingTypeId, Effect, GatherId, HappinessFactorId, ModKey, ProfessionId, ResourceCategory, ResourceId } from '../game/types';
import { signedPercent } from '../utils/format';
import { Pill } from './kit';

/** Zufriedenheitsfaktoren in der Sprache der Oberfläche. */
export const FACTOR_NAMES: Record<HappinessFactorId, string> = {
  food: 'Nahrung', housing: 'Wohnraum', taxes: 'Steuern', security: 'Sicherheit', religion: 'Glaube',
  entertainment: 'Unterhaltung', health: 'Gesundheit', work: 'Arbeit',
};

/** Art der Zahl: Prozent, flache Punkte, Schalter; `inverse` = weniger ist besser. */
interface ModInfo { label: string; kind?: 'flat' | 'hours' | 'switch'; inverse?: boolean; /** Bezeichnung bei genau 1. */ one?: string }

const FIXED: Record<string, ModInfo> = {
  'prod.all': { label: 'Produktion' },
  'input.all': { label: 'Rohstoffverbrauch', inverse: true },
  'storage.all': { label: 'Lagerkapazität' },
  'pop.cap': { label: 'Wohnraum' },
  'pop.growth': { label: 'Zuzug' },
  'happiness.flat': { label: 'Zufriedenheit', kind: 'flat' },
  'security.flat': { label: 'Sicherheit', kind: 'flat' },
  'tax.income': { label: 'Steuereinnahmen' },
  wages: { label: 'Löhne', inverse: true },
  upkeep: { label: 'Gebäudeunterhalt', inverse: true },
  'trade.sell': { label: 'Verkaufspreise' },
  'trade.buy': { label: 'Rabatt beim Einkauf' },
  'trade.capacity': { label: 'Handelskapazität' },
  'trade.routes': { label: 'Handelsrouten', one: 'Handelsroute', kind: 'flat' },
  'research.speed': { label: 'Forschungstempo' },
  'research.cost': { label: 'Forschungskosten', inverse: true },
  'research.queue': { label: 'Forschungsplätze', one: 'Forschungsplatz', kind: 'flat' },
  'build.speed': { label: 'Bautempo' },
  'build.cost': { label: 'Baukosten', inverse: true },
  'build.slots': { label: 'Bautrupps', one: 'Bautrupp', kind: 'flat' },
  'gather.all': { label: 'Sammelertrag' },
  'gather.crit': { label: 'Chance auf Glückstreffer' },
  'gather.critPower': { label: 'Stärke der Glückstreffer' },
  'gather.rush': { label: 'Fleißrausch' },
  'worker.efficiency': { label: 'Arbeitsleistung' },
  'military.attack': { label: 'Angriff' },
  'military.defense': { label: 'Verteidigung' },
  'military.upkeep': { label: 'Sold', inverse: true },
  'military.recruitSpeed': { label: 'Ausbildungstempo der Truppen' },
  'expedition.speed': { label: 'Expeditionstempo' },
  'expedition.loot': { label: 'Expeditionsbeute' },
  'diplomacy.gain': { label: 'Diplomatisches Geschick' },
  'event.luck': { label: 'Glück bei Ereignissen' },
  'xp.gain': { label: 'Erfahrung' },
  'quest.reward': { label: 'Aufgabenbelohnung' },
  'legacy.gain': { label: 'Vermächtnispunkte' },
  'offline.cap': { label: 'Offline-Fortschritt', kind: 'hours' },
  'feature.autoAssign': { label: 'Automatische Arbeitsverteilung', kind: 'switch' },
};

export function modInfo(key: ModKey): ModInfo {
  const fixed = FIXED[key];
  if (fixed) return fixed;
  const at = key.lastIndexOf('.');
  const id = key.slice(at + 1);
  switch (key.slice(0, at)) {
    case 'prod.cat': return { label: `Produktion ${BUILDING_CATEGORY_NAMES[id as BuildingCategory]}` };
    case 'prod.building': return { label: `Produktion ${BUILDING_MAP[id as BuildingTypeId].name}` };
    case 'prod.res': return { label: RESOURCE_MAP[id as ResourceId].name };
    case 'input.building': return { label: `Verbrauch ${BUILDING_MAP[id as BuildingTypeId].name}`, inverse: true };
    case 'storage.cat': return { label: `Lager: ${CATEGORY_NAMES[id as ResourceCategory]}` };
    case 'storage.res': return { label: `Lager: ${RESOURCE_MAP[id as ResourceId].name}` };
    case 'happiness': return { label: FACTOR_NAMES[id as HappinessFactorId], kind: 'flat' };
    case 'gather': return { label: GATHER_MAP[id as GatherId].name };
    case 'profession': return { label: `Leistung der ${PROFESSION_MAP[id as ProfessionId].plural}` };
    case 'market': return { label: `Nachfrage nach ${RESOURCE_MAP[id as ResourceId].name}` };
    default: return { label: key };
  }
}

/** Deutscher Klartext, z. B. „+10 % Produktion“, „+1 Bautrupp“. `scale` multipliziert den Wert (Stufen, Ränge). */
export function effectText(effect: Effect, scale = 1): string {
  const info = modInfo(effect.mod);
  const value = effect.add * scale;
  if (info.kind === 'switch') return info.label;
  const sign = value >= 0 ? '+' : '−';
  const amount = Math.abs(value).toLocaleString('de-DE', { maximumFractionDigits: 1 });
  if (info.kind === 'hours') return `${sign}${amount} h ${info.label}`;
  if (info.kind === 'flat') return `${sign}${amount} ${Math.abs(value) === 1 && info.one ? info.one : info.label}`;
  return `${signedPercent(value, Math.abs(value) < 0.1 ? 1 : 0)} ${info.label}`;
}

/** Ist der Effekt für den Spieler vorteilhaft? */
export const isGood = (effect: Effect): boolean => (modInfo(effect.mod).inverse ? effect.add < 0 : effect.add > 0);

export function EffectList({ effects, scale = 1 }: { effects: readonly Effect[]; scale?: number }) {
  return (
    <span className="k-costs">
      {effects.map((e) => <Pill key={e.mod} tone={isGood(e) ? 'good' : 'bad'}>{effectText(e, scale)}</Pill>)}
    </span>
  );
}
