/** Lesehilfen der Aufgabenansicht: Symbole, Hinführungen, Lagerhinweise, Restzeiten und Sammelabholung. */
import { ACHIEVEMENTS } from '../../game/data/achievements';
import { BUILDING_MAP } from '../../game/data/buildings';
import { GATHERS } from '../../game/data/gathering';
import { KINGDOM_MAP } from '../../game/data/kingdoms';
import { REGION_MAP } from '../../game/data/regions';
import { RESOURCE_MAP } from '../../game/data/resources';
import { TECH_MAP } from '../../game/data/techs';
import { entries, freeSpace } from '../../game/engine/resources';
import { isUnlocked } from '../../game/systems/buildings';
import { activeRecipe } from '../../game/systems/production';
import {
  achievementStatus, activeQuests, claimAchievement, claimChallenge, claimQuest, questProgress, questReward, type ClaimedReward, type QuestProgress,
} from '../../game/systems/quests';
import type {
  AchievementDef, ActionResult, ActiveQuest, Building, BuildingTypeId, Cost, GameState, GatherId, GotoTarget, IllustrationId, KingdomId, MetricKey, QuestDef, RegionId, ResourceId,
} from '../../game/types';
import { producersOf } from '../kingdom/logic';

// ───────────────────────────── Symbole ─────────────────────────────

const PLAIN_ICONS: Record<string, string> = {
  age: 'ui:crown', level: 'ui:level', pop: 'ui:population', popCap: 'ui:home', happiness: 'ui:happiness', security: 'ui:security', gold: 'res:gold',
  'building.total': 'ui:hammer', 'tech.total': 'nav:research', 'region.claimed': 'nav:map', 'kingdom.treaties': 'ui:treaty', 'kingdom.alliances': 'ui:alliance',
  'army.power': 'ui:sword', 'army.size': 'ui:sword', 'wonder.stages': 'building:wonder', 'prestige.count': 'ui:legacy', 'prestige.points': 'ui:legacy',
};

/** Zähler ohne eigene Ware. */
const COUNTER_ICONS: Record<string, string> = {
  taps: 'prof:woodcutter', rushes: 'ui:sparkle', toolUpgrades: 'ui:hammer', helped: 'ui:builder', cheered: 'ui:cheer', built: 'building:hut', upgraded: 'ui:upgrade',
  immigrants: 'building:tent', festivals: 'happy:entertainment', trained: 'prof:craftsman', researched: 'nav:research', questsDone: 'ui:quest', 'traded.gold': 'ui:trade',
  contracts: 'ui:scroll', routesRun: 'ui:route', merchantDeals: 'prof:merchant', explored: 'ui:search', expeditions: 'ui:expedition', victories: 'ui:sword',
  raidsRepelled: 'ui:shield', gifts: 'ui:gift', events: 'ui:event', wonderStages: 'building:wonder', taxes: 'happy:taxes',
};

const after = (key: string, prefix: string): string | null => (key.startsWith(prefix) ? key.slice(prefix.length) : null);

/** Symbol einer Kennzahl; null, wenn keines zugeordnet ist (Tests stellen sicher, dass alle Aufgaben eines haben). */
export function metricIcon(metric: MetricKey): string | null {
  if (PLAIN_ICONS[metric]) return PLAIN_ICONS[metric];
  let id: string | null;
  if ((id = after(metric, 'building.count.') ?? after(metric, 'building.level.')) && id in BUILDING_MAP) return `building:${id}`;
  if ((id = after(metric, 'res.')) && id in RESOURCE_MAP) return `res:${id}`;
  if ((id = after(metric, 'tech.')) && TECH_MAP[id]) return `tech:${TECH_MAP[id]!.branch}`;
  if (after(metric, 'region.outpost.')) return 'ui:outpost';
  if (after(metric, 'region.challenge.')) return 'ui:trophy';
  if (after(metric, 'region.')) return 'nav:map';
  if ((id = after(metric, 'kingdom.relation.'))) return `crest:${id}`;
  if (after(metric, 'wonder.')) return 'building:wonder';
  if ((id = after(metric, 'counter.') ?? after(metric, 'lifetime.'))) {
    if (COUNTER_ICONS[id]) return COUNTER_ICONS[id];
    const res = id.slice(id.indexOf('.') + 1);
    if (/^(produced|gathered|spent|sold)\./.test(id) && res in RESOURCE_MAP) return `res:${res}`;
  }
  return null;
}

/** Symbol des Ziels, das gerade ansteht. */
export function questIcon(def: QuestDef, progress?: QuestProgress): string {
  const open = progress?.objectives.findIndex((o) => !o.done) ?? 0;
  return metricIcon((def.objectives[Math.max(0, open)] ?? def.objectives[0])?.metric ?? '') ?? 'ui:quest';
}

const SCENES: Partial<Record<GotoTarget, IllustrationId>> = {
  gather: 'settlers', build: 'settlers', workers: 'craftsmen', production: 'craftsmen', kingdom: 'council', economy: 'merchant', market: 'merchant', population: 'feast',
  research: 'council', talents: 'council', map: 'discovery', regions: 'discovery', diplomacy: 'diplomacy', military: 'battle', age: 'festival', prestige: 'dynasty', wonders: 'castle',
};
/** Stimmungsbild einer Hauptaufgabe. */
export function questScene(def: QuestDef): IllustrationId {
  const metric = def.objectives[0]?.metric ?? '';
  if (/\.(farm|mill|bakery|livestock|fisher|hunter)$/.test(metric)) return 'harvest';
  if (/\.(sawmill|stonemason|smithy|smelter|weaver|glassworks|mine|quarry|tools|iron)$/.test(metric)) return 'craftsmen';
  if (/\.(castle|cathedral)$/.test(metric)) return 'castle';
  if (/\.(magetower|alchemylab|observatory)$/.test(metric) || metric.includes('magic_highlands')) return 'magic';
  if (/\.(tradehouse|bank)$/.test(metric)) return 'merchant';
  if (/\.(library|academy|university)$/.test(metric)) return 'council';
  if (/\.(tavern|festivals)$/.test(metric)) return 'feast';
  return SCENES[def.goto ?? 'kingdom'] ?? 'castle';
}

// ───────────────────────────── Hinführung ─────────────────────────────

/** Ein Blatt, das am Ziel zusätzlich geöffnet wird. */
export type JumpSheet =
  | { name: 'build'; params: { category?: string; type?: BuildingTypeId } }
  | { name: 'building'; params: { uid: number } }
  | { name: 'gather'; params: { id?: GatherId } }
  | { name: 'tech'; params: { tech: string } }
  | { name: 'region'; params: { region: RegionId } }
  | { name: 'kingdom'; params: { kingdom: KingdomId } }
  | { name: 'happiness'; params: object };
export interface Jump {
  target: GotoTarget;
  /** Wohin es geht, z. B. „Baumenü“. */
  label: string;
  /** Genauer Reiter und Angaben für den Bildschirm, wenn das Ziel tiefer liegt als die Hinführung. */
  tab?: string;
  params?: Readonly<Record<string, string>>;
  sheet?: JumpSheet;
}

const PLACE: Record<GotoTarget, string> = {
  kingdom: 'Zum Dorf', build: 'Zum Baumenü', gather: 'Zum Sammeln', economy: 'Zur Wirtschaft', production: 'Zur Produktion', market: 'Zum Handel', population: 'Zum Volk',
  workers: 'Zu den Arbeitern', research: 'Zur Forschung', talents: 'Zu den Talenten', map: 'Zur Weltkarte', regions: 'Zur Weltkarte', diplomacy: 'Zu den Reichen',
  military: 'Zum Heer', age: 'Zum Zeitalter', prestige: 'Zur Dynastie', wonders: 'Zum Weltwunder', quests: 'Zu den Aufgaben',
};
const plain = (target: GotoTarget): Jump => ({ target, label: PLACE[target] });

/** Zähler, deren Handlung an einer bestimmten Stelle eines Bildschirms liegt. */
const COUNTER_JUMPS: Record<string, Jump> = {
  festivals: { target: 'population', label: 'Zum Volksfest', tab: 'overview', params: { focus: 'festival' } },
  trained: { target: 'population', label: 'Zu den Berufen', tab: 'professions' },
  taxes: { target: 'economy', label: 'Zu den Finanzen', tab: 'finance' },
  contracts: { target: 'market', label: 'Zu den Aufträgen', params: { view: 'contracts' } },
  merchantDeals: { target: 'market', label: 'Zu den Händlern', params: { view: 'offers' } },
  routesRun: { target: 'market', label: 'Zu den Handelsrouten', params: { view: 'routes' } },
  toolUpgrades: { target: 'gather', label: 'Zu den Werkzeugen' },
};

/**
 * Genaues Ziel einer Kennzahl; null, wenn das route-Feld der Aufgabe besser passt.
 * `prefer`: Gebäude, um die es der Aufgabe geht, falls mehrere dieselbe Ware herstellen.
 */
export function metricJump(state: GameState, metric: MetricKey, prefer: readonly BuildingTypeId[] = []): Jump | null {
  let id: string | null;
  if ((id = after(metric, 'building.count.')) && id in BUILDING_MAP) return buildJump(state, id as BuildingTypeId);
  if ((id = after(metric, 'building.level.')) && id in BUILDING_MAP) {
    const best = state.buildings.filter((b) => b.type === id && b.level > 0).sort((a, b) => b.level - a.level)[0];
    const name = BUILDING_MAP[id as BuildingTypeId].name;
    return best ? { target: 'kingdom', label: name, sheet: { name: 'building', params: { uid: best.uid } } } : buildJump(state, id as BuildingTypeId);
  }
  if (metric === 'pop' || metric === 'popCap') return { target: 'build', label: 'Zum Wohnungsbau', sheet: { name: 'build', params: { category: 'housing' } } };
  if (metric === 'happiness') return { target: 'population', label: 'Zur Stimmung', sheet: { name: 'happiness', params: {} } };
  if (metric === 'age') return plain('age');
  if (metric.startsWith('wonder.')) return plain('wonders');
  if (metric === 'tech.total') return plain('research');
  if ((id = after(metric, 'tech.')) && TECH_MAP[id]) return { target: 'research', label: PLACE.research, sheet: { name: 'tech', params: { tech: id } } };
  if ((id = after(metric, 'region.outpost.') ?? after(metric, 'region.challenge.') ?? after(metric, 'region.')) && id in REGION_MAP) return regionJump(id as RegionId);
  if ((id = after(metric, 'kingdom.relation.')) && id in KINGDOM_MAP) {
    return { target: 'diplomacy', label: KINGDOM_MAP[id as KingdomId].name, sheet: { name: 'kingdom', params: { kingdom: id as KingdomId } } };
  }
  if ((id = after(metric, 'counter.gathered.'))) {
    const gather = GATHERS.find((g) => g.resource === id);
    if (gather) return { target: 'gather', label: gather.name, sheet: { name: 'gather', params: { id: gather.id } } };
  }
  if ((id = after(metric, 'counter.produced.')) && id in RESOURCE_MAP) return producerJump(state, id as ResourceId, prefer);
  if ((id = after(metric, 'counter.'))) return COUNTER_JUMPS[id] ?? null;
  return null;
}

/** Zum Betrieb, der eine Ware herstellt; steht noch keiner, zu seinem Bau. */
function producerJump(state: GameState, res: ResourceId, prefer: readonly BuildingTypeId[]): Jump | null {
  const types = producersOf(res);
  const rank = (b: Building): number => (prefer.includes(b.type) ? 200 : 0) + (activeRecipe(b)?.outputs[res] ? 100 : 0) + b.level;
  const own = state.buildings.filter((b) => b.level > 0 && types.includes(b.type)).sort((a, b) => rank(b) - rank(a))[0];
  if (own) return { target: 'kingdom', label: BUILDING_MAP[own.type].name, sheet: { name: 'building', params: { uid: own.uid } } };
  const type = types.find((t) => prefer.includes(t)) ?? types.find((t) => state.buildings.some((b) => b.type === t)) ?? types.find((t) => isUnlocked(state, t)) ?? types[0];
  return type ? buildJump(state, type) : null;
}

const regionJump = (region: RegionId): Jump => ({ target: 'regions', label: REGION_MAP[region].name, sheet: { name: 'region', params: { region } } });

function buildJump(state: GameState, type: BuildingTypeId): Jump {
  const def = BUILDING_MAP[type];
  if (def.region) return regionJump(def.region);
  // Wird bereits gebaut: zur Baustelle statt noch einmal ins Baumenü.
  const site = state.buildings.find((b) => b.type === type && b.level === 0);
  if (site) return { target: 'kingdom', label: 'Zur Baustelle', sheet: { name: 'building', params: { uid: site.uid } } };
  return { target: 'build', label: PLACE.build, sheet: { name: 'build', params: { type } } };
}

/** Führt zum ersten offenen Ziel einer Aufgabe. */
export function questJump(state: GameState, def: QuestDef, progress: QuestProgress): Jump {
  const open = def.objectives[Math.max(0, progress.objectives.findIndex((o) => !o.done))];
  const prefer = def.objectives.flatMap((o) => after(o.metric, 'building.count.') ?? []).filter((id): id is BuildingTypeId => id in BUILDING_MAP);
  return (open && metricJump(state, open.metric, prefer)) ?? plain(def.goto ?? 'kingdom');
}

// ───────────────────────────── Belohnung und Lager ─────────────────────────────

/** Mengen, die beim Abholen nicht mehr ins Lager passen. */
export function rewardLoss(state: GameState, resources: Cost): Cost {
  const lost: Cost = {};
  for (const [res, amount] of entries(resources)) {
    const over = Math.floor(amount - freeSpace(state, res));
    if (over >= 1) lost[res] = over;
  }
  return lost;
}

/** Ab diesem Anteil einer Ware fragt die Oberfläche nach, statt still etwas verfallen zu lassen. */
const LOSS_LIMIT = 0.1;
export const isWasteful = (state: GameState, resources: Cost): boolean =>
  entries(rewardLoss(state, resources)).some(([res, lost]) => lost > (resources[res] ?? 0) * LOSS_LIMIT);

/** „120 Holz, 40 Stein und 5 Gold“ */
export function costText(cost: Cost): string {
  const parts = entries(cost).map(([res, amount]) => `${Math.floor(amount).toLocaleString('de-DE')} ${RESOURCE_MAP[res].name}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}` : (parts[0] ?? '');
}

// ───────────────────────────── Abzeichen und Sammelabholung ─────────────────────────────

export interface ReadyCounts { active: number; daily: number; weekly: number; achievements: number; total: number; /** Davon ohne nennenswerten Verlust abholbar. */ fitting: number }

export function readyCounts(state: GameState): ReadyCounts {
  const { quests } = state;
  let fitting = 0;
  const ready = (list: readonly ActiveQuest[]): number => {
    const done = list.filter((q) => questProgress(state, q).done);
    fitting += done.filter((q) => !isWasteful(state, questReward(state, q.id).resources)).length;
    return done.length;
  };
  const active = ready(quests.active), daily = ready(quests.daily.filter((c) => !c.claimed)), weekly = ready(quests.weekly.filter((c) => !c.claimed));
  const achievements = achievementStatus(state).filter((a) => a.claimable).length;
  return { active, daily, weekly, achievements, total: active + daily + weekly + achievements, fitting: fitting + achievements };
}

export interface CollectedAll { count: number; /** Wegen voller Lager liegen geblieben. */ skipped: number; reward: ClaimedReward }

/** Holt alles ab, was ohne nennenswerten Verlust ins Lager passt. Folgeaufgaben, die schon erfüllt sind, zählen mit. */
export function claimAll(state: GameState): ActionResult<CollectedAll> {
  const total: Partial<Record<ResourceId, number>> = {};
  let count = 0, xp = 0;
  const book = (result: ActionResult<ClaimedReward>): boolean => {
    if (!result.ok) return false;
    count++;
    xp += result.value.xp;
    for (const [res, amount] of entries(result.value.resources)) total[res] = (total[res] ?? 0) + amount;
    return true;
  };
  const fits = (id: string) => !isWasteful(state, questReward(state, id).resources);

  for (const kind of ['daily', 'weekly'] as const) {
    state.quests[kind].forEach((c, i) => {
      if (!c.claimed && questProgress(state, c).done && fits(c.id)) book(claimChallenge(state, kind, i));
    });
  }
  for (;;) {
    const next = activeQuests(state).find((q) => q.progress.done && fits(q.def.id));
    if (!next || !book(claimQuest(state, next.def.id))) break;
  }
  for (const status of achievementStatus(state)) {
    for (let tier = status.claimed; tier < status.reached; tier++) if (claimAchievement(state, status.def.id).ok) count++;
  }
  const left = readyCounts(state);
  const skipped = left.active + left.daily + left.weekly;
  if (count === 0) return { ok: false, error: skipped > 0 ? 'Dein Lager ist zu voll für diese Belohnungen' : 'Gerade liegt nichts zum Abholen bereit' };
  return { ok: true, value: { count, skipped, reward: { resources: total, xp } } };
}

// ───────────────────────────── Restzeiten ─────────────────────────────

const secondsUntil = (now: Date, days: number): number =>
  Math.max(0, (new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime() - now.getTime()) / 1000);
/** Sekunden bis zur örtlichen Mitternacht; berücksichtigt die Zeitumstellung. */
export const untilNextDay = (now: Date): number => secondsUntil(now, 1);
/** Sekunden bis Montag 0 Uhr (Wochenwechsel nach ISO 8601). */
export const untilNextWeek = (now: Date): number => secondsUntil(now, 8 - (now.getDay() || 7));

// ───────────────────────────── Errungenschaften ─────────────────────────────

export interface AchievementGroup { id: string; name: string; icon: string; members: readonly string[] }
export const ACHIEVEMENT_GROUPS: readonly AchievementGroup[] = [
  { id: 'hands', name: 'Mit eigenen Händen', icon: 'gather:wood', members: ['hands_wood', 'hands_stone', 'hands_food', 'hands_gold', 'taps', 'rushes', 'tools', 'helper', 'cheers'] },
  { id: 'living', name: 'Bauen und Wohnen', icon: 'ui:home', members: ['builder', 'upgrader', 'population', 'immigrants', 'happiness', 'security', 'festivals', 'trainer'] },
  { id: 'growth', name: 'Wachsen und Wissen', icon: 'nav:research', members: ['level', 'ages', 'researcher', 'scholar_king', 'quests'] },
  {
    id: 'workshops', name: 'Werkstätten', icon: 'tech:crafting',
    members: ['make_planks', 'make_bricks', 'make_iron', 'make_tools', 'make_bread', 'make_cloth', 'make_ale', 'make_glass', 'make_books', 'make_marble', 'make_jewelry', 'make_regalia'],
  },
  { id: 'trade', name: 'Handel', icon: 'ui:trade', members: ['trade_gold', 'contracts', 'routes', 'merchants', 'spender'] },
  { id: 'frontier', name: 'Jenseits der Grenzen', icon: 'nav:map', members: ['explorer', 'claims', 'expeditions', 'victories', 'defender', 'army', 'envoys', 'alliances'] },
  { id: 'fate', name: 'Schicksal und Ewigkeit', icon: 'ui:legacy', members: ['events', 'wonders', 'dynasties'] },
];
const grouped = new Set(ACHIEVEMENT_GROUPS.flatMap((g) => g.members));
/** Neue Errungenschaften ohne Zuordnung; leer, solange die Tests grün sind. */
export const UNGROUPED: readonly string[] = ACHIEVEMENTS.filter((a) => !grouped.has(a.id)).map((a) => a.id);

const SINGULAR: Record<string, string> = {
  Regionen: 'eine Region', Volksfeste: 'ein Volksfest', Überfälle: 'einen Überfall', Bündnisse: 'ein Bündnis', Etappen: 'eine Etappe',
};
/** „Erkunde 1 Regionen.“ → „Erkunde eine Region.“ */
export const achievementText = (text: string): string => text.replace(/(^|\s)1 (\p{L}+)/u, (all, space: string, word: string) => (SINGULAR[word] ? space + SINGULAR[word] : all));

export const achievementIcon = (def: AchievementDef): string => metricIcon(def.metric) ?? 'ui:trophy';
export const TIER_TOTAL = ACHIEVEMENTS.reduce((sum, a) => sum + a.tiers.length, 0);
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;
