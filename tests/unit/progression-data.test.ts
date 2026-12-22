import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@/game/data/achievements';
import { AGES } from '@/game/data/ages';
import { CHALLENGE_SCALE, QUEST } from '@/game/data/balance-quests';
import { BUILDING_MAP, BUILDINGS } from '@/game/data/buildings';
import { GATHER_MAP } from '@/game/data/gathering';
import { PROFESSION_MAP } from '@/game/data/professions';
import { DAILY_QUESTS, MAIN_QUESTS, QUESTS, SIDE_QUESTS, WEEKLY_QUESTS } from '@/game/data/quests';
import { RECIPES } from '@/game/data/recipes';
import { REGIONS } from '@/game/data/regions';
import { CATEGORY_NAMES, RESOURCE_MAP } from '@/game/data/resources';
import { TALENTS, TALENT_MAP } from '@/game/data/talents';
import { TECH_BRANCHES, TECH_MAP, TECHS } from '@/game/data/techs';
import { TROOPS } from '@/game/data/troops';
import { derived, touch } from '@/game/engine/derived';
import { getMetric } from '@/game/engine/metrics';
import { createGame } from '@/game/engine/state';
import type { AgeIndex, Building, BuildingTypeId, Effect, GameState, Requirement, ResourceId } from '@/game/types';

const newGame = (): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 7, now: 0 });
const unique = (ids: string[]) => expect(new Set(ids).size).toBe(ids.length);

const HAPPINESS = ['food', 'housing', 'taxes', 'security', 'religion', 'entertainment', 'health', 'work'];
const EXACT = new Set([
  'prod.all', 'input.all', 'storage.all', 'pop.cap', 'pop.growth', 'happiness.flat', 'security.flat', 'tax.income', 'wages', 'upkeep',
  'trade.sell', 'trade.buy', 'trade.capacity', 'trade.routes', 'research.speed', 'research.cost', 'research.queue',
  'build.speed', 'build.cost', 'build.slots', 'gather.all', 'gather.crit', 'gather.critPower', 'gather.rush', 'worker.efficiency',
  'military.attack', 'military.defense', 'military.upkeep', 'military.recruitSpeed', 'expedition.speed', 'expedition.loot',
  'diplomacy.gain', 'event.luck', 'xp.gain', 'quest.reward', 'legacy.gain', 'offline.cap', 'feature.autoAssign',
]);

function isModKey(key: string): boolean {
  if (EXACT.has(key)) return true;
  const last = key.slice(key.lastIndexOf('.') + 1);
  const prefix = key.slice(0, key.lastIndexOf('.'));
  switch (prefix) {
    case 'prod.cat': return BUILDINGS.some((b) => b.category === last);
    case 'prod.building': case 'input.building': return last in BUILDING_MAP;
    case 'prod.res': case 'storage.res': return last in RESOURCE_MAP;
    case 'storage.cat': return last in CATEGORY_NAMES;
    case 'happiness': return HAPPINESS.includes(last);
    case 'gather': return last in GATHER_MAP;
    case 'profession': return last in PROFESSION_MAP;
    default: return false;
  }
}

const checkEffects = (owner: string, effects: readonly Effect[]) => {
  for (const e of effects) {
    expect(isModKey(e.mod), `${owner}: ${e.mod}`).toBe(true);
    expect(Number.isFinite(e.add) && e.add !== 0, `${owner}: ${e.mod}`).toBe(true);
    // Schalter und Plätze wirken nur ganzzahlig.
    if (/\.(slots|queue|routes|autoAssign)$/.test(e.mod)) expect(Number.isInteger(e.add), `${owner}: ${e.mod}`).toBe(true);
  }
};

const effectSources: [string, readonly Effect[]][] = [
  ...TECHS.map((t): [string, readonly Effect[]] => [t.id, t.effects]),
  ...TALENTS.map((t): [string, readonly Effect[]] => [t.id, t.effectsPerRank]),
  ...ACHIEVEMENTS.map((a): [string, readonly Effect[]] => [a.id, a.effectsPerTier]),
];

const sum = (key: string): number => TECHS.flatMap((t) => t.effects).filter((e) => e.mod === key).reduce((s, e) => s + e.add, 0);
const top = (id: string): number => ACHIEVEMENTS.find((a) => a.id === id)!.tiers.at(-1)!;

describe('Technologien', () => {
  it('hat eindeutige IDs und 9–11 Einträge in jedem der sieben Zweige', () => {
    unique(TECHS.map((t) => t.id));
    unique(TECHS.map((t) => t.name));
    expect(TECH_BRANCHES).toHaveLength(7);
    for (const branch of TECH_BRANCHES) {
      const n = TECHS.filter((t) => t.branch === branch).length;
      expect(n, branch).toBeGreaterThanOrEqual(9);
      expect(n, branch).toBeLessThanOrEqual(11);
    }
  });

  it('belegt jede Rasterposition je Zweig höchstens einmal', () => {
    unique(TECHS.map((t) => `${t.branch}:${t.row}:${t.col}`));
    for (const t of TECHS) expect([0, 1, 2], t.id).toContain(t.col);
  });

  it('hat vorhandene Voraussetzungen, die stets weiter oben stehen (und damit zyklenfrei sind)', () => {
    for (const t of TECHS) {
      if (t.row > 0) expect(t.prereqs.length, t.id).toBeGreaterThan(0);
      for (const id of t.prereqs) {
        const p = TECH_MAP[id];
        expect(p, `${t.id} → ${id}`).toBeDefined();
        expect(p!.row, `${t.id} → ${id}`).toBeLessThan(t.row);
        expect(p!.age, `${t.id} → ${id}`).toBeLessThanOrEqual(t.age);
      }
    }
  });

  it('enthält alle geforderten Technologien', () => {
    const required: Record<string, AgeIndex> = {
      stewardship: 2, formation_training: 2, archery: 2, fortification: 3, chivalry: 4, battle_magic: 5,
      cartography: 2, seafaring: 3, desert_survival: 4, runology: 5,
    };
    for (const [id, age] of Object.entries(required)) expect(TECH_MAP[id]?.age, id).toBe(age);
    expect(TECH_MAP.stewardship?.effects).toContainEqual({ mod: 'feature.autoAssign', add: 1 });
  });

  it('ist spätestens im Zeitalter der Dinge verfügbar, die sie freischaltet, und sagt das auch', () => {
    // Truppen dürfen vor ihrer Technologie gelistet sein; dort zählt nur, dass es sie gibt.
    const users: { id: string; age: number; requires?: Requirement[] }[] = [...BUILDINGS, ...RECIPES, ...REGIONS, ...TROOPS.map((t) => ({ ...t, age: 6 }))];
    let checked = 0;
    for (const user of users) {
      for (const r of user.requires ?? []) {
        if (!r.metric.startsWith('tech.') || r.metric === 'tech.total') continue;
        const tech = TECH_MAP[r.metric.slice(5)];
        expect(tech, `${user.id} → ${r.metric}`).toBeDefined();
        expect(tech!.age, `${user.id} → ${r.metric}`).toBeLessThanOrEqual(user.age);
        expect(tech!.unlocks?.length ?? 0, tech!.id).toBeGreaterThan(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(21);
  });

  it('bietet vor jedem Zeitalter deutlich mehr Technologien, als der Aufstieg verlangt', () => {
    for (const age of AGES) {
      const min = age.requirements.find((r) => r.metric === 'tech.total')?.min;
      if (!min) continue;
      const available = TECHS.filter((t) => t.age < age.index).length;
      expect(available, age.id).toBeGreaterThanOrEqual(Math.ceil(min * 1.2));
    }
  });

  it('hält die Forschungsdauer im vorgesehenen Rahmen je Zeitalter', () => {
    const range: Record<number, [number, number]> = { 1: [5, 20], 2: [15, 60], 3: [60, 200], 4: [200, 650], 5: [1000, 2000], 6: [1200, 2400] };
    for (const t of TECHS) {
      const [min, max] = range[t.age]!;
      expect(t.time / 60, t.id).toBeGreaterThanOrEqual(min);
      expect(t.time / 60, t.id).toBeLessThanOrEqual(max);
    }
  });

  it('wirkt spürbar: jede Technologie hat Effekte, und Plätze sind wie geplant verteilt', () => {
    for (const t of TECHS) expect(t.effects.length, t.id).toBeGreaterThan(0);
    expect(sum('build.slots')).toBe(2);
    expect(sum('research.queue')).toBe(2);
    expect(sum('offline.cap')).toBe(4);
    expect(sum('trade.routes')).toBeGreaterThanOrEqual(2);
    expect(sum('research.cost')).toBeGreaterThan(-0.5);
  });

  it('verlangt nur Waren, die im jeweiligen Zeitalter ohne die Technologie selbst herstellbar sind', () => {
    const descendsFrom = (id: string, ancestor: string): boolean =>
      id === ancestor || (TECH_MAP[id]?.prereqs ?? []).some((p) => descendsFrom(p, ancestor));
    const base: ResourceId[] = ['gold', 'wood', 'stone', 'food', 'clay', 'fiber', 'water'];
    for (const t of TECHS) {
      for (const res of Object.keys(t.cost) as ResourceId[]) {
        if (base.includes(res)) continue;
        const ok = RECIPES.some((r) => {
          if (r.outputs[res] === undefined || Math.max(r.age, BUILDING_MAP[r.building].age) > t.age) return false;
          const gates = [...(r.requires ?? []), ...(BUILDING_MAP[r.building].requires ?? [])].filter((q) => q.metric.startsWith('tech.'));
          return gates.every((q) => !descendsFrom(q.metric.slice(5), t.id) && (TECH_MAP[q.metric.slice(5)]?.age ?? 9) <= t.age);
        });
        expect(ok, `${t.id} benötigt ${res}`).toBe(true);
      }
    }
  });

  it('bleibt mit maßvoll ausgebauten Lagern bezahlbar', () => {
    // Rathausstufe laut Aufstieg in dieses Zeitalter, dazu wenige mittelhohe Lagerhäuser.
    const setups: Record<number, [BuildingTypeId, number][]> = {
      1: [['townhall', 2], ['warehouse', 1]],
      2: [['townhall', 4], ['warehouse', 3]],
      3: [['townhall', 6], ['warehouse', 5], ['warehouse', 4]],
      4: [['townhall', 8], ['warehouse', 7], ['warehouse', 7], ['bank', 2]],
      5: [['townhall', 9], ['warehouse', 9], ['warehouse', 9], ['warehouse', 8], ['bank', 5], ['treasury', 2]],
      6: [['townhall', 11], ['warehouse', 11], ['warehouse', 11], ['warehouse', 10], ['bank', 7], ['treasury', 5]],
    };
    for (const [age, list] of Object.entries(setups)) {
      const state = newGame();
      state.age = Number(age) as AgeIndex;
      const template = state.buildings[0] as Building;
      state.buildings = list.map(([type, level], i) => ({ ...template, uid: i + 1, type, level }));
      touch(state);
      const cap = derived(state).capacity;
      for (const t of TECHS.filter((x) => x.age === state.age)) {
        for (const [res, amount] of Object.entries(t.cost) as [ResourceId, number][]) {
          expect(amount, `${t.id}: ${res} (Lager ${cap[res]})`).toBeLessThanOrEqual(cap[res] * 0.9);
        }
      }
    }
  });
});

describe('Talente', () => {
  it('hat je Zweig sieben Talente in fünf Reihen mit gültigen Ketten', () => {
    unique(TALENTS.map((t) => t.id));
    for (const branch of ['diligence', 'prosperity', 'wisdom'] as const) {
      const list = TALENTS.filter((t) => t.branch === branch);
      expect(list, branch).toHaveLength(7);
      expect(new Set(list.map((t) => t.row))).toEqual(new Set([0, 1, 2, 3, 4]));
    }
    for (const t of TALENTS) {
      expect(t.maxRank).toBeGreaterThanOrEqual(3);
      expect(t.maxRank).toBeLessThanOrEqual(5);
      expect(t.effectsPerRank.length, t.id).toBeGreaterThan(0);
      if (t.row === 0) expect(t.requires, t.id).toBeUndefined();
      else {
        const parent = TALENT_MAP[t.requires ?? ''];
        expect(parent?.branch, t.id).toBe(t.branch);
        expect(parent!.row, t.id).toBeLessThan(t.row);
      }
    }
  });
});

describe('Effekte', () => {
  it('nutzt nur dokumentierte Modifikator-Schlüssel', () => {
    for (const [owner, effects] of effectSources) checkEffects(owner, effects);
    for (const q of QUESTS) checkEffects(q.id, q.reward.effects?.effects ?? []);
  });

  it('erhöht nur die Produktion von Gebäuden, die etwas herstellen', () => {
    for (const [owner, effects] of effectSources) {
      for (const e of effects) {
        const m = /^(?:prod|input)\.building\.(.+)$/.exec(e.mod);
        if (m) expect(BUILDING_MAP[m[1] as BuildingTypeId].recipes?.length ?? 0, `${owner}: ${e.mod}`).toBeGreaterThan(0);
        const r = /^prod\.res\.(.+)$/.exec(e.mod);
        if (r && r[1] !== 'gold') expect(RECIPES.some((x) => x.outputs[r[1] as ResourceId]), `${owner}: ${e.mod}`).toBe(true);
      }
    }
  });
});

describe('Errungenschaften', () => {
  it('hat rund vierzig oder mehr Einträge mit 3–5 aufsteigenden Stufen und Platzhalter', () => {
    unique(ACHIEVEMENTS.map((a) => a.id));
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(40);
    for (const a of ACHIEVEMENTS) {
      expect(a.tiers.length, a.id).toBeGreaterThanOrEqual(3);
      expect(a.tiers.length, a.id).toBeLessThanOrEqual(5);
      expect([...a.tiers].sort((x, y) => x - y), a.id).toEqual(a.tiers);
      unique(a.tiers.map(String));
      expect(a.description, a.id).toContain('{n}');
      expect(a.effectsPerTier.length, a.id).toBeGreaterThan(0);
    }
  });

  it('verlangt nichts Unmögliches', () => {
    expect(top('scholar_king')).toBeLessThanOrEqual(TECHS.length);
    expect(top('claims')).toBeLessThanOrEqual(REGIONS.length - 1);
    expect(top('ages')).toBe(AGES.length - 1);
  });
});

/** Zähler, die irgendwo im Spiel tatsächlich erhöht werden. */
const COUNTERS = new Set([
  'taps', 'rushes', 'built', 'upgraded', 'researched', 'toolUpgrades', 'trained', 'festivals', 'cheered', 'helped', 'immigrants', 'taxes',
  'traded.gold', 'contracts', 'routesRun', 'merchantDeals', 'events', 'expeditions', 'victories', 'raidsRepelled', 'gifts', 'explored',
  'wonderStages', 'questsDone',
]);

describe('Kennzahlen', () => {
  const metrics: [string, string][] = [
    ...ACHIEVEMENTS.map((a): [string, string] => [a.id, a.metric]),
    ...QUESTS.flatMap((q) => [...q.objectives.map((o): [string, string] => [q.id, o.metric]), ...(q.requires ?? []).map((r): [string, string] => [q.id, r.metric])]),
  ];

  it('lassen sich alle auf einem neuen Spielstand auswerten', () => {
    const state = newGame();
    for (const [owner, metric] of metrics) {
      expect(() => getMetric(state, metric), `${owner}: ${metric}`).not.toThrow();
      expect(Number.isFinite(getMetric(state, metric)), `${owner}: ${metric}`).toBe(true);
    }
  });

  it('verweisen nur auf Zähler, die das Spiel führt', () => {
    for (const [owner, metric] of metrics) {
      const name = /^(?:counter|lifetime)\.(.+)$/.exec(metric)?.[1];
      if (!name) continue;
      const [group, id = ''] = name.split('.');
      const known = COUNTERS.has(name)
        || (group === 'gathered' && id in GATHER_MAP)
        || (group === 'produced' && RECIPES.some((r) => r.outputs[id as ResourceId]))
        || (group === 'spent' && id in RESOURCE_MAP);
      expect(known, `${owner}: ${metric}`).toBe(true);
    }
  });
});

describe('Quests', () => {
  it('hat eindeutige IDs, vollständige Texte und den geplanten Umfang', () => {
    unique(QUESTS.map((q) => q.id));
    unique(QUESTS.map((q) => q.name));
    expect(MAIN_QUESTS.length).toBeGreaterThanOrEqual(45);
    expect(SIDE_QUESTS.length).toBeGreaterThanOrEqual(35);
    expect(DAILY_QUESTS.length).toBeGreaterThanOrEqual(16);
    expect(WEEKLY_QUESTS.length).toBeGreaterThanOrEqual(10);
    for (const q of QUESTS) {
      expect(q.text.length, q.id).toBeGreaterThan(40);
      expect(q.goto, q.id).toBeDefined();
      expect(q.objectives.length, q.id).toBeGreaterThan(0);
      for (const o of q.objectives) expect(o.target, q.id).toBeGreaterThan(0);
      if (q.category === 'main' || q.category === 'side') expect(q.hint, q.id).toBeTruthy();
      const { resources = {}, minutes = [], xp = 0 } = q.reward;
      expect(Object.keys(resources).length + minutes.length + xp, q.id).toBeGreaterThan(0);
      for (const res of [...Object.keys(resources), ...minutes.map((m) => m.res)]) expect(res in RESOURCE_MAP, `${q.id}: ${res}`).toBe(true);
    }
  });

  it('führt als eine einzige Kette vom ersten Holz bis zum Dynastiewechsel', () => {
    MAIN_QUESTS.forEach((q, i) => expect(q.after, q.id).toBe(MAIN_QUESTS[i - 1]?.id));
    expect(MAIN_QUESTS[0]?.objectives[0]?.metric).toBe('counter.gathered.wood');
    expect(MAIN_QUESTS.at(-1)?.objectives[0]?.metric).toBe('prestige.count');
    const ages = MAIN_QUESTS.flatMap((q) => q.objectives.filter((o) => o.metric === 'age').map((o) => o.target));
    expect(ages).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('verlangt in Hauptquests nichts, was erst ein späteres Zeitalter erlaubt', () => {
    let age = 0;
    for (const q of MAIN_QUESTS) {
      for (const o of q.objectives) {
        const building = /^building\.(?:count|level)\.(.+)$/.exec(o.metric)?.[1] as BuildingTypeId | undefined;
        if (building) expect(BUILDING_MAP[building].age, q.id).toBeLessThanOrEqual(age);
        const tech = /^tech\.(.+)$/.exec(o.metric)?.[1];
        if (tech === 'total') expect(TECHS.filter((t) => t.age <= age).length, q.id).toBeGreaterThanOrEqual(o.target);
        else if (tech) expect(TECH_MAP[tech]!.age, q.id).toBeLessThanOrEqual(age);
        const res = /^counter\.produced\.(.+)$/.exec(o.metric)?.[1] as ResourceId | undefined;
        if (res) expect(RECIPES.some((r) => r.outputs[res] && r.age <= age), q.id).toBe(true);
        const resAge = Object.keys(q.reward.resources ?? {}).map((r) => RESOURCE_MAP[r as ResourceId].age);
        for (const a of resAge) expect(a, `${q.id}: Belohnung`).toBeLessThanOrEqual(Math.max(age, o.metric === 'age' ? o.target : 0));
        if (o.metric === 'age') age = o.target;
      }
    }
    expect(age).toBe(6);
  });

  it('hat Skalierungen für alle wechselnden Aufgaben und genug Auswahl ab der Siedlerzeit', () => {
    const templates = [...DAILY_QUESTS, ...WEEKLY_QUESTS];
    expect(Object.keys(CHALLENGE_SCALE).sort()).toEqual(templates.map((q) => q.id).sort());
    for (const q of templates) {
      expect(q.objectives.every((o) => o.delta), q.id).toBe(true);
      expect(q.requires?.find((r) => r.metric === 'age')?.min ?? 0, q.id).toBe(CHALLENGE_SCALE[q.id]!.fromAge);
    }
    expect(DAILY_QUESTS.filter((q) => !q.requires?.length).length).toBeGreaterThanOrEqual(QUEST.dailyCount);
    expect(WEEKLY_QUESTS.filter((q) => !q.requires?.length).length).toBeGreaterThanOrEqual(QUEST.weeklyCount);
  });
});
