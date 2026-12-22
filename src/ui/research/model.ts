/** Reine Lesefunktionen für Forschungsbaum, Talente, Zeitalter und Dynastie. Verändern nie den Zustand. */
import { BUILDING_MAP, BUILDINGS } from '../../game/data/buildings';
import { RECIPES } from '../../game/data/recipes';
import { REGIONS } from '../../game/data/regions';
import { TALENTS } from '../../game/data/talents';
import { TECH_MAP, TECHS } from '../../game/data/techs';
import { TROOPS } from '../../game/data/troops';
import { derived } from '../../game/engine/derived';
import { computeRates } from '../../game/engine/rates';
import { capacity, entries, missing } from '../../game/engine/resources';
import { scaled, staffing } from '../../game/engine/staffing';
import { techCost } from '../../game/systems/research';
import type { AgeIndex, Building, Cost, GameState, GotoTarget, MetricKey, Requirement, ResourceId, TalentBranch, TalentDef, TechBranch, TechDef } from '../../game/types';

// ───────────────────────────── Zustand einer Technologie ─────────────────────────────

export type TechStatus =
  | { kind: 'done' }
  | { kind: 'active'; progress: number; left: number }
  | { kind: 'queued'; place: number }
  | { kind: 'ready' }
  /** Es fehlen nur Waren. */
  | { kind: 'poor'; missing: ResourceId }
  | { kind: 'locked'; by: 'age' | 'prereq' | 'library' };

export const hasLibrary = (state: GameState): boolean => state.buildings.some((b) => b.type === 'library' && b.level > 0);

export function techStatus(state: GameState, def: TechDef): TechStatus {
  const { done, queue } = state.research;
  if (done.includes(def.id)) return { kind: 'done' };
  const place = queue.findIndex((q) => q.tech === def.id);
  if (place === 0) {
    const progress = queue[0]?.progress ?? 0;
    return { kind: 'active', progress: progress / def.time, left: (def.time - progress) / derived(state).researchSpeed };
  }
  if (place > 0) return { kind: 'queued', place };
  if (state.age < def.age) return { kind: 'locked', by: 'age' };
  if (def.prereqs.some((id) => !isKnown(state, id))) return { kind: 'locked', by: 'prereq' };
  if (!hasLibrary(state)) return { kind: 'locked', by: 'library' };
  const lack = missing(state, techCost(state, def.id))[0];
  return lack ? { kind: 'poor', missing: lack[0] } : { kind: 'ready' };
}

/** Erforscht oder bereits in der Reihe. */
export const isKnown = (state: GameState, id: string): boolean => state.research.done.includes(id) || state.research.queue.some((q) => q.tech === id);

/** Reihe mit Restzeit des Eintrags selbst (`left`) und Zeit bis zu seinem Abschluss (`until`). */
export function queueTimes(state: GameState): { def: TechDef; progress: number; left: number; until: number }[] {
  const speed = derived(state).researchSpeed;
  let until = 0;
  return state.research.queue.flatMap((q) => {
    const def = TECH_MAP[q.tech];
    if (!def) return [];
    const left = Math.max(0, def.time - q.progress) / speed;
    until += left;
    return [{ def, progress: q.progress / def.time, left, until }];
  });
}

/** Technologien, die beim Abbrechen von `id` mit aus der Reihe fallen. */
export function cancelledWith(state: GameState, id: string): TechDef[] {
  const out = new Set<string>();
  const visit = (base: string) => {
    for (const q of state.research.queue) {
      if (!out.has(q.tech) && TECH_MAP[q.tech]?.prereqs.includes(base)) {
        out.add(q.tech);
        visit(q.tech);
      }
    }
  };
  visit(id);
  return [...out].flatMap((t) => TECH_MAP[t] ?? []);
}

const followers = new Map<string, TechDef[]>();
for (const def of TECHS) for (const p of def.prereqs) followers.set(p, [...(followers.get(p) ?? []), def]);
/** Technologien, die direkt auf dieser aufbauen. */
export const followersOf = (id: string): readonly TechDef[] => followers.get(id) ?? [];

export interface Unlock { icon: string; name: string; kind: string }
const needs = (list: readonly Requirement[] | undefined, id: string) => !!list?.some((r) => r.metric === `tech.${id}`);
/** Alles, was die Technologie freischaltet, direkt aus den Spieldaten. */
export function unlocksOf(id: string): Unlock[] {
  return [
    ...BUILDINGS.filter((b) => needs(b.requires, id)).map((b) => ({ icon: `building:${b.id}`, name: b.name, kind: 'Gebäude' })),
    ...RECIPES.filter((r) => needs(r.requires, id)).map((r) => ({ icon: `res:${Object.keys(r.outputs)[0]}`, name: r.name, kind: `Rezept: ${BUILDING_MAP[r.building].name}` })),
    ...TROOPS.filter((t) => needs(t.requires, id)).map((t) => ({ icon: `troop:${t.id}`, name: t.name, kind: 'Truppen' })),
    ...REGIONS.filter((r) => needs(r.requires, id)).map((r) => ({ icon: 'ui:expedition', name: r.name, kind: 'Region zum Erkunden' })),
  ];
}

export interface Shortage {
  res: ResourceId; amount: number;
  /** Sekunden, bis genug da ist; null ohne Zuwachs. */
  eta: number | null;
  /** Das Lager fasst die geforderte Menge gar nicht. */
  tooSmall: boolean;
}
export function shortages(state: GameState, cost: Cost): Shortage[] {
  const lack = missing(state, cost);
  if (lack.length === 0) return [];
  const rates = computeRates(state);
  const need = new Map(entries(cost));
  return lack.map(([res, amount]) => {
    const net = rates[res].net;
    const tooSmall = (need.get(res) ?? 0) > capacity(state, res);
    return { res, amount, tooSmall, eta: net > 0.05 && !tooSmall ? (amount / net) * 60 : null };
  });
}

export interface SpeedSource { building: Building; name: string; value: number; staffed: number }
/** Gebäude, die das Forschungstempo tragen. */
export const speedSources = (state: GameState): SpeedSource[] =>
  state.buildings
    .filter((b) => b.level > 0 && BUILDING_MAP[b.type].researchSpeed)
    .map((b) => {
      const staffed = b.paused ? 0 : staffing(b);
      return { building: b, name: BUILDING_MAP[b.type].name, staffed, value: scaled(BUILDING_MAP[b.type].researchSpeed, b.level) * staffed };
    });

export const branchTechs = (branch: TechBranch): TechDef[] => TECHS.filter((t) => t.branch === branch);

// ───────────────────────────── Anordnung der Bäume ─────────────────────────────

export interface TreeItem { id: string; row: number; col: 0 | 1 | 2; prereqs: readonly string[]; section: number }
export interface TreeBeam { section: number; y: number }
export interface TreeNode { id: string; col: 0 | 1 | 2; y: number }
/** Verbindung: senkrecht in Spalte `fromCol` von y0 bis y1, waagerecht auf y1, dann in Spalte `toCol` hinunter bis y2. */
export interface TreeEdge { from: string; to: string; fromCol: number; toCol: number; y0: number; y1: number; y2: number }
export interface TreeLayout { height: number; beams: TreeBeam[]; nodes: TreeNode[]; edges: TreeEdge[] }

export const TREE = { beam: 44, node: 114, plate: 66, gap: 24, head: 24, foot: 12, turn: 12 } as const;

/**
 * Ordnet Einträge zeilenweise an. Mit `beams` beginnt jeder Abschnitt mit einem Balken; Abschnitte in `folded`
 * zeigen nur ihn, Linien von dort beginnen dann hinter dem Balken.
 */
export function layoutTree(items: readonly TreeItem[], folded: ReadonlySet<number>, beams = true): TreeLayout {
  const out: TreeLayout = { height: 0, beams: [], nodes: [], edges: [] };
  const origin = new Map<string, number>();
  let y = beams ? 0 : 8;
  for (const section of [...new Set(items.map((i) => i.section))].sort((a, b) => a - b)) {
    const own = items.filter((i) => i.section === section);
    if (beams) out.beams.push({ section, y });
    if (beams && folded.has(section)) {
      for (const i of own) origin.set(i.id, y + TREE.beam / 2);
      y += TREE.beam + 6;
      continue;
    }
    if (beams) y += TREE.beam + TREE.head;
    const rows = [...new Set(own.map((i) => i.row))].sort((a, b) => a - b);
    rows.forEach((row, n) => {
      if (n > 0) y += TREE.gap;
      for (const i of own.filter((o) => o.row === row)) {
        out.nodes.push({ id: i.id, col: i.col, y });
        origin.set(i.id, y + TREE.plate);
      }
      y += TREE.node;
    });
    y += TREE.foot;
  }
  out.height = y;
  const placed = new Map(items.map((i) => [i.id, i]));
  for (const node of out.nodes) {
    for (const id of placed.get(node.id)?.prereqs ?? []) {
      const source = placed.get(id), y0 = origin.get(id);
      if (source && y0 !== undefined) out.edges.push({ from: id, to: node.id, fromCol: source.col, toCol: node.col, y0, y1: node.y - TREE.turn, y2: node.y });
    }
  }
  return out;
}

/** Abschnitt, der alle zusammengeklappten Zeitalter vertritt. */
export const FOLDED = 0;
/** Zeitalter bis `foldTo` liegen gemeinsam im Abschnitt FOLDED (Technologien beginnen erst im Zeitalter 1). */
export const techItems = (branch: TechBranch, foldTo = 0): TreeItem[] =>
  branchTechs(branch).map((t) => ({ id: t.id, row: t.row, col: t.col, prereqs: t.prereqs, section: t.age <= foldTo ? FOLDED : t.age }));

/** Einzelne Talente stehen mittig, Paare außen – jeweils unter ihrer Voraussetzung. */
export function talentItems(branch: TalentBranch): TreeItem[] {
  const list = TALENTS.filter((t) => t.branch === branch);
  const cols = new Map<string, 0 | 1 | 2>();
  return list.map((t) => {
    const row = list.filter((o) => o.row === t.row);
    const above = t.requires ? cols.get(t.requires) : undefined;
    const col = row.length === 1 ? 1 : above === 0 || above === 2 ? above : row[0] === t ? 0 : 2;
    cols.set(t.id, col);
    return { id: t.id, row: t.row, col, prereqs: t.requires ? [t.requires] : [], section: 0 };
  });
}

/** Vollständig erforschte Zeitalter eines Zweigs, solange spätere noch offen sind. */
export function finishedAges(state: GameState, branch: TechBranch): AgeIndex[] {
  const list = branchTechs(branch);
  const open = list.filter((t) => !state.research.done.includes(t.id)).map((t) => t.age);
  if (open.length === 0) return [];
  const first = Math.min(...open);
  return [...new Set(list.map((t) => t.age))].filter((age) => age < first);
}

export const talentsIn = (branch: TalentBranch): TalentDef[] => TALENTS.filter((t) => t.branch === branch);
export const talentPointsIn = (state: GameState, branch: TalentBranch): number =>
  talentsIn(branch).reduce((sum, t) => sum + (state.talents[t.id] ?? 0), 0);

// ───────────────────────────── Zeitalter ─────────────────────────────

export type RequirementTarget = { goto: GotoTarget } | { building: number } | { happiness: true } | null;
/** Wohin man geht, um eine Bedingung zu erfüllen. */
export function requirementTarget(state: GameState, metric: MetricKey): RequirementTarget {
  if (metric.startsWith('building.level.')) {
    const type = metric.slice(15);
    const best = state.buildings.filter((b) => b.type === type).sort((a, b) => b.level - a.level)[0];
    return best ? { building: best.uid } : { goto: 'build' };
  }
  if (metric.startsWith('building.')) return { goto: 'build' };
  if (metric.startsWith('tech.')) return { goto: 'research' };
  if (metric.startsWith('region.')) return { goto: 'regions' };
  if (metric.startsWith('army.')) return { goto: 'military' };
  if (metric.startsWith('wonder.')) return { goto: 'wonders' };
  if (metric.startsWith('kingdom.')) return { goto: 'diplomacy' };
  if (metric.startsWith('counter.produced.')) return { goto: 'production' };
  if (metric === 'counter.traded.gold') return { goto: 'market' };
  if (metric === 'pop' || metric === 'popCap') return { goto: 'population' };
  if (metric === 'happiness') return { happiness: true };
  return null;
}

// ───────────────────────────── Dynastie ─────────────────────────────

const ROMAN: readonly [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const toRoman = (n: number): string => {
  let rest = n, out = '';
  for (const [value, sign] of ROMAN) while (rest >= value) { out += sign; rest -= value; }
  return out;
};
const fromRoman = (text: string): number => {
  for (let n = 1; n < 90; n++) if (toRoman(n) === text) return n;
  return 0;
};

/** Namensvorschlag für die Nachfolge: „Mathilda“ → „Mathilda II.“ → „Mathilda III.“ */
export function successorName(ruler: string, limit: number): string {
  const name = ruler.trim();
  const match = /^(.*\S)\s+([IVXL]+)\.$/.exec(name);
  const number = match ? fromRoman(match[2] ?? '') : 0;
  const base = number > 0 ? (match?.[1] ?? name) : name;
  const suffix = ` ${toRoman(Math.max(1, number) + 1)}.`;
  return base ? base.slice(0, limit - suffix.length).trimEnd() + suffix : '';
}
