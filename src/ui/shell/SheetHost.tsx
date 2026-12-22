import type { ComponentType } from 'react';
import { closeSheet, useUi, type SheetMap, type SheetName } from '../../store';
import '../economy/sheets';
import { RouteSheet } from '../economy/RouteSheet';
import { TradeSheet } from '../economy/TradeSheet';
import { AgeSheet } from '../sheets/AgeSheet';
import { BuildSheet } from '../sheets/BuildSheet';
import { BuildingSheet } from '../sheets/BuildingSheet';
import { EffectsSheet } from '../sheets/EffectsSheet';
import { GatherSheet } from '../sheets/GatherSheet';
import { HappinessSheet } from '../sheets/HappinessSheet';
import { KingdomSheet } from '../sheets/KingdomSheet';
import { LogSheet } from '../sheets/LogSheet';
import { PrestigeSheet } from '../sheets/PrestigeSheet';
import { QuestsSheet } from '../sheets/QuestsSheet';
import { RegionSheet } from '../sheets/RegionSheet';
import { ResourceSheet } from '../sheets/ResourceSheet';
import { SavesSheet } from '../sheets/SavesSheet';
import { SettingsSheet } from '../sheets/SettingsSheet';
import { TechSheet } from '../sheets/TechSheet';
import { WondersSheet } from '../sheets/WondersSheet';

/** Jedes Blatt erhält seine Parameter und `onClose`; es rendert selbst ein <Sheet>. */
export type SheetProps<K extends SheetName> = SheetMap[K] & { onClose: () => void };

const SHEETS: { [K in SheetName]: ComponentType<SheetProps<K>> } = {
  age: AgeSheet, build: BuildSheet, building: BuildingSheet, effects: EffectsSheet, gather: GatherSheet, happiness: HappinessSheet, kingdom: KingdomSheet, log: LogSheet,
  prestige: PrestigeSheet, quests: QuestsSheet, region: RegionSheet, resource: ResourceSheet, route: RouteSheet, saves: SavesSheet, settings: SettingsSheet, tech: TechSheet, trade: TradeSheet, wonders: WondersSheet,
};

/** Zeigt nur das oberste Blatt; darunterliegende kehren beim Schließen zurück. */
export function SheetHost({ only }: { only?: readonly SheetName[] }) {
  const top = useUi((s) => s.sheets[s.sheets.length - 1] ?? null);
  if (!top || (only && !only.includes(top.name))) return null;
  const Content = SHEETS[top.name] as ComponentType<Record<string, unknown>>;
  return <Content key={top.id} {...top.params} onClose={() => closeSheet(top.id)} />;
}
