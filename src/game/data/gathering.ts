import type { GatherDef, GatherId } from '../types';

export const GATHERS: readonly GatherDef[] = [
  { id: 'wood', name: 'Holz sammeln', verb: 'Hacken', resource: 'wood', base: 1, tool: 'Axt', age: 0, toolCost: { wood: 40, stone: 15 }, toolCostGrowth: 1.85 },
  { id: 'stone', name: 'Stein abbauen', verb: 'Schlagen', resource: 'stone', base: 1, tool: 'Spitzhacke', age: 0, toolCost: { wood: 50, stone: 15 }, toolCostGrowth: 1.85 },
  { id: 'food', name: 'Beeren pflücken', verb: 'Pflücken', resource: 'food', base: 1, tool: 'Korb', age: 0, toolCost: { wood: 45, food: 30 }, toolCostGrowth: 1.85 },
  { id: 'gold', name: 'Abgaben einsammeln', verb: 'Kassieren', resource: 'gold', base: 0.5, tool: 'Geldbeutel', age: 0, toolCost: { gold: 60, food: 40 }, toolCostGrowth: 1.95 },
  { id: 'clay', name: 'Lehm stechen', verb: 'Graben', resource: 'clay', base: 1, tool: 'Spaten', age: 0, toolCost: { wood: 60, stone: 30 }, toolCostGrowth: 1.85 },
  { id: 'fiber', name: 'Flachs raufen', verb: 'Raufen', resource: 'fiber', base: 1, tool: 'Sichel', age: 1, toolCost: { planks: 20, stone: 40 }, toolCostGrowth: 1.85 },
];
export const GATHER_MAP = Object.fromEntries(GATHERS.map((g) => [g.id, g])) as Record<GatherId, GatherDef>;
export const GATHER_IDS: readonly GatherId[] = GATHERS.map((g) => g.id);
