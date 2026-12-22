import { SAVE_VERSION, START } from '../data/balance';
import { GATHER_IDS } from '../data/gathering';
import { KINGDOM_IDS } from '../data/kingdoms';
import { PROFESSION_IDS } from '../data/professions';
import { REGION_IDS } from '../data/regions';
import { RESOURCE_IDS } from '../data/resources';
import { TROOP_IDS } from '../data/troops';
import { WONDER_IDS } from '../data/wonders';
import type { Building, GameState, PrestigeState } from '../types';
import { initialMilitary } from '../systems/military';
import { initialTrade } from '../systems/trade';
import { initialEvents } from '../systems/events';
import { initialQuests } from '../systems/quests';

export interface NewGameOptions {
  kingdomName: string;
  rulerName: string;
  seed: number;
  now: number;
}

function record<K extends string, V>(ids: readonly K[], make: (id: K) => V): Record<K, V> {
  return Object.fromEntries(ids.map((id) => [id, make(id)])) as Record<K, V>;
}

export const emptyPrestige = (): PrestigeState => ({ count: 0, points: 0, totalPoints: 0, perks: {}, heritage: null, chronicle: [] });

const starter = (uid: number, type: Building['type'], x: number, y: number): Building => ({
  uid, type, level: 1, x, y, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
  buildSeq: 0, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
});

export function createGame(options: NewGameOptions): GameState {
  const state: GameState = {
    version: SAVE_VERSION,
    kingdomName: options.kingdomName.trim() || 'Eichental',
    rulerName: options.rulerName.trim() || 'Alrik',
    createdAt: options.now,
    lastSeen: options.now,
    time: 0,
    rng: options.seed | 0,
    nextId: 100,
    age: 0,
    level: 1,
    xp: 0,
    talentPoints: 0,
    talents: {},
    resources: record(RESOURCE_IDS, (id) => START.resources[id] ?? 0),
    seen: { gold: true, wood: true, stone: true, food: true, water: true },
    buildings: [starter(1, 'townhall', 19, 18), starter(2, 'tent', 17, 21)],
    map: { seed: options.seed, cleared: [] },
    population: {
      total: START.population, growthProgress: 0, happiness: START.happiness, foodSupply: 1, waterSupply: 1, autoAssign: false,
      training: record(PROFESSION_IDS, () => 0),
    },
    economy: { tax: 2, unpaid: 0, goldHistory: [], goldBook: [] },
    research: { done: [], queue: [] },
    trade: initialTrade(),
    regions: record(REGION_IDS, (id) => ({
      status: id === 'green_valley' ? 'claimed' : 'unknown', exploreLeft: 0, road: 0, outpost: 0, challengeDone: false,
    })),
    quests: initialQuests(),
    events: initialEvents(),
    effects: [],
    kingdoms: record(KINGDOM_IDS, () => ({ discovered: false, relation: 0, treaty: false, alliance: false, giftReadyAt: 0, mission: null, conflict: null })),
    military: initialMilitary(),
    gather: { tools: record(GATHER_IDS, () => 0), rest: {}, zeal: 0, rushUntil: 0 },
    wonders: record(WONDER_IDS, () => ({ stage: 0, buildLeft: 0 })),
    gloryLevel: 0,
    festivalReadyAt: 0,
    prestige: emptyPrestige(),
    counters: {},
    lifetime: {},
    log: [],
    tutorialSeen: [],
  };
  state.military.troops = record(TROOP_IDS, () => 0);
  return state;
}
