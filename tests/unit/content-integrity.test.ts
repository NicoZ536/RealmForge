/** Inhaltsprüfung: Alle Daten verweisen auf Vorhandenes, alle Symbole und Bilder existieren. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@/game/data/achievements';
import { AGES } from '@/game/data/ages';
import { BUILDING_CATEGORY_NAMES, BUILDING_MAP, BUILDINGS } from '@/game/data/buildings';
import { EVENTS } from '@/game/data/events';
import { GATHERS } from '@/game/data/gathering';
import { KINGDOM_MAP, KINGDOMS } from '@/game/data/kingdoms';
import { HERITAGES, PERKS } from '@/game/data/prestige';
import { PROFESSIONS } from '@/game/data/professions';
import { QUEST_MAP, QUESTS } from '@/game/data/quests';
import { RECIPES } from '@/game/data/recipes';
import { REGION_MAP, REGIONS } from '@/game/data/regions';
import { RESOURCE_MAP, RESOURCES } from '@/game/data/resources';
import { TALENT_MAP, TALENTS } from '@/game/data/talents';
import { TECH_MAP, TECHS } from '@/game/data/techs';
import { EXPEDITIONS, TROOPS } from '@/game/data/troops';
import { GLORY, WONDERS } from '@/game/data/wonders';
import { getMetric } from '@/game/engine/metrics';
import { createGame } from '@/game/engine/state';
import { eventView, spawnEvent } from '@/game/systems/events';
import type { Cost, Effect, Requirement } from '@/game/types';
import { hasIcon } from '@/gfx/icons';
import { ILLUSTRATION_IDS } from '@/gfx/illustrations';
import { ROUTES } from '@/store/ui';
import { modInfo } from '@/ui/effects';

type Ref = [owner: string, value: string];
const missing = (refs: Iterable<Ref>, known: (value: string) => boolean): string[] => [...new Set([...refs].filter(([, v]) => !known(v)).map(([o, v]) => `${o} → ${v}`))];
const newGame = () => createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 7, now: 0 });

const SETS: Record<string, readonly { id: string }[]> = {
  Ressourcen: RESOURCES, Gebäude: BUILDINGS, Rezepte: RECIPES, Technologien: TECHS, Regionen: REGIONS, Reiche: KINGDOMS, Aufgaben: QUESTS, Errungenschaften: ACHIEVEMENTS,
  Ereignisse: EVENTS, Talente: TALENTS, Vermächtnisse: PERKS, Erbschaften: HERITAGES, Truppen: TROOPS, Expeditionen: EXPEDITIONS, Weltwunder: WONDERS, Sammeln: GATHERS, Berufe: PROFESSIONS, Zeitalter: AGES,
};

/** Durchläuft alle Daten und sammelt jeden Wert, dessen Schlüssel auf `match` passt. */
function collect(match: (key: string, value: unknown) => boolean): { owner: string; value: unknown }[] {
  const found: { owner: string; value: unknown }[] = [];
  const walk = (owner: string, node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    for (const [key, value] of Object.entries(node)) {
      if (match(key, value)) found.push({ owner, value });
      walk(owner, value);
    }
  };
  for (const list of Object.values(SETS)) for (const entry of list) walk(entry.id, entry);
  walk('Ruhm', GLORY);
  return found;
}

const COST_KEYS = new Set(['cost', 'resources', 'inputs', 'outputs', 'supplies', 'roadCost', 'outpostCost', 'toolCost']);
const costs = collect((key, value) => COST_KEYS.has(key) && typeof value === 'object' && !Array.isArray(value)) as { owner: string; value: Cost }[];
const metrics = collect((key) => key === 'metric') as { owner: string; value: string }[];
const mods = collect((key) => key === 'mod') as { owner: string; value: Effect['mod'] }[];

describe('Kennungen und Verweise', () => {
  it.each(Object.entries(SETS))('%s: keine doppelten Kennungen', (_name, list) => {
    const ids = list.map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('verwendet in Kosten, Belohnungen und Rezepten nur vorhandene Waren mit gültigen Mengen', () => {
    expect(costs.length).toBeGreaterThan(200);
    expect(missing(costs.flatMap((c) => Object.keys(c.value).map((res): Ref => [c.owner, res])), (v) => v in RESOURCE_MAP)).toEqual([]);
    expect(costs.filter((c) => Object.values(c.value).some((n) => !(n > 0) || !Number.isFinite(n))).map((c) => c.owner)).toEqual([]);
    expect(missing((collect((key, v) => key === 'res' && typeof v === 'string') as { owner: string; value: string }[]).map((r): Ref => [r.owner, r.value]), (v) => v in RESOURCE_MAP)).toEqual([]);
  });

  it('prüft nur auswertbare Kennzahlen', () => {
    const state = newGame();
    const broken = missing(metrics.map((m): Ref => [m.owner, m.value]), (metric) => {
      try { return Number.isFinite(getMetric(state, metric)); } catch { return false; }
    });
    expect(broken).toEqual([]);
    const products = metrics.filter((m) => /^(counter|lifetime)\.(produced|gathered|spent)\./.test(m.value)).map((m): Ref => [m.owner, m.value.split('.')[2]!]);
    expect(missing(products, (v) => v in RESOURCE_MAP)).toEqual([]);
  });

  it('beschreibt jeden Bonus in Klartext', () => {
    expect(missing(mods.map((m): Ref => [m.owner, m.value]), (key) => {
      try { return modInfo(key).label !== key && !modInfo(key).label.includes('undefined'); } catch { return false; }
    })).toEqual([]);
  });

  it('verknüpft Gebäude, Rezepte, Regionen, Reiche, Truppen, Technologien und Talente richtig', () => {
    const recipes = new Set(RECIPES.map((r) => r.id));
    expect(missing(BUILDINGS.flatMap((b) => (b.recipes ?? []).map((r): Ref => [b.id, r])), (v) => recipes.has(v))).toEqual([]);
    expect(missing(RECIPES.map((r): Ref => [r.id, r.building]), (v) => v in BUILDING_MAP)).toEqual([]);
    expect(RECIPES.filter((r) => !BUILDING_MAP[r.building].recipes?.includes(r.id)).map((r) => r.id)).toEqual([]);
    expect(missing(REGIONS.flatMap((r) => r.links.map((l): Ref => [r.id, l])), (v) => v in REGION_MAP)).toEqual([]);
    expect(missing(REGIONS.flatMap((r) => r.buildings.map((b): Ref => [r.id, b])), (v) => BUILDING_MAP[v as never] !== undefined)).toEqual([]);
    expect(REGIONS.flatMap((r) => r.buildings.filter((b) => BUILDING_MAP[b].region !== r.id))).toEqual([]);
    expect(missing([...BUILDINGS, ...EVENTS, ...EXPEDITIONS].flatMap((d): Ref[] => (d.region ? [[d.id, d.region]] : [])), (v) => v in REGION_MAP)).toEqual([]);
    expect(missing(REGIONS.flatMap((r) => r.resources.map((x): Ref => [r.id, x])), (v) => v in RESOURCE_MAP)).toEqual([]);
    expect(missing(KINGDOMS.flatMap((k) => [...k.buys, ...k.sells, ...k.likes].map((x): Ref => [k.id, x])), (v) => v in RESOURCE_MAP)).toEqual([]);
    expect(missing(TECHS.flatMap((t) => t.prereqs.map((p): Ref => [t.id, p])), (v) => TECH_MAP[v] !== undefined)).toEqual([]);
    expect(missing(TALENTS.flatMap((t): Ref[] => (t.requires ? [[t.id, t.requires]] : [])), (v) => TALENT_MAP[v] !== undefined)).toEqual([]);
    const perks = new Set(PERKS.map((p) => p.id)), troops = new Set<string>(TROOPS.map((t) => t.id));
    expect(missing(PERKS.flatMap((p): Ref[] => (p.requires ? [[p.id, p.requires]] : [])), (v) => perks.has(v))).toEqual([]);
    expect(missing(PERKS.flatMap((p) => (p.start?.techs ?? []).map((t): Ref => [p.id, t])), (v) => TECH_MAP[v] !== undefined)).toEqual([]);
    expect(missing(EXPEDITIONS.flatMap((e) => Object.keys(e.enemy).map((t): Ref => [e.id, t])), (v) => troops.has(v))).toEqual([]);
    expect(missing(TROOPS.flatMap((t): Ref[] => (t.strongVs ? [[t.id, t.strongVs]] : [])), (v) => troops.has(v))).toEqual([]);
    const partners = EVENTS.flatMap((e) => e.choices.flatMap((c) => [...c.outcomes, ...(c.failOutcomes ?? [])]).flatMap((o): Ref[] => (o.kind === 'relation' ? [[e.id, o.kingdom]] : [])));
    expect(missing(partners, (v) => v === 'random' || v in KINGDOM_MAP)).toEqual([]);
  });
});

describe('Aufgaben', () => {
  it('führen auf vorhandene Ziele, haben Ziele und verweisen auf vorhandene Vorgänger', () => {
    expect(missing(QUESTS.flatMap((q): Ref[] => (q.goto ? [[q.id, q.goto]] : [])), (v) => v in ROUTES)).toEqual([]);
    expect(QUESTS.filter((q) => !q.goto || q.objectives.length === 0 || q.objectives.some((o) => !(o.target > 0) || !o.label)).map((q) => q.id)).toEqual([]);
    expect(missing(QUESTS.flatMap((q): Ref[] => (q.after ? [[q.id, q.after]] : [])), (v) => QUEST_MAP[v] !== undefined)).toEqual([]);
  });

  it('bilden keine Kreise und lassen sich alle vom Anfang aus erreichen', () => {
    for (const quest of QUESTS) {
      const seen = new Set<string>();
      for (let at: typeof quest | undefined = quest; at; at = at.after ? QUEST_MAP[at.after] : undefined) {
        expect(seen.has(at.id), `Kreis bei ${quest.id}`).toBe(false);
        seen.add(at.id);
      }
    }
    const main = QUESTS.filter((q) => q.category === 'main');
    expect(main.filter((q) => !q.after)).toHaveLength(1);
    // Jede Hauptaufgabe hat höchstens eine Fortsetzung, sonst bliebe ein Zweig unerreichbar.
    expect(new Set(main.map((q) => q.after)).size).toBe(main.length);
  });

  it('Technologien hängen nicht im Kreis voneinander ab', () => {
    const state = new Map<string, 'open' | 'done'>();
    const visit = (id: string): void => {
      if (state.get(id) === 'done') return;
      expect(state.get(id), `Kreis bei ${id}`).toBeUndefined();
      state.set(id, 'open');
      TECH_MAP[id]!.prereqs.forEach(visit);
      state.set(id, 'done');
    };
    TECHS.forEach((t) => visit(t.id));
  });
});

describe('Symbole und Bilder', () => {
  it('gibt es für jede Ware, jedes Gebäude, jeden Beruf und alles übrige aus den Daten', () => {
    const names: Ref[] = [
      ...RESOURCES.map((r): Ref => [r.id, `res:${r.id}`]), ...BUILDINGS.map((b): Ref => [b.id, `building:${b.id}`]), ...PROFESSIONS.map((p): Ref => [p.id, `prof:${p.id}`]),
      ...GATHERS.map((g): Ref => [g.id, `gather:${g.id}`]), ...TECHS.map((t): Ref => [t.id, `tech:${t.branch}`]), ...TALENTS.map((t): Ref => [t.id, `talent:${t.branch}`]),
      ...TROOPS.map((t): Ref => [t.id, `troop:${t.id}`]), ...KINGDOMS.map((k): Ref => [k.id, `crest:${k.id}`]),
      ...['food', 'housing', 'taxes', 'security', 'religion', 'entertainment', 'health', 'work'].map((f): Ref => [f, `happy:${f}`]),
    ];
    expect(missing(names, hasIcon)).toEqual([]);
    expect(Object.keys(BUILDING_CATEGORY_NAMES).length).toBeGreaterThan(0);
  });

  it('zeigt in jeder Ereignisfolge ein vorhandenes Symbol', () => {
    const state = newGame();
    for (const k of KINGDOMS) state.kingdoms[k.id].discovered = true;
    const icons: Ref[] = EVENTS.flatMap((def) => {
      state.events.pending = [];
      const view = eventView(state, spawnEvent(state, def.id)!)!;
      return view.choices.flatMap((c) => [...c.preview, ...c.risk]).map((g): Ref => [def.id, g.icon]);
    });
    expect(icons.length).toBeGreaterThan(100);
    expect(missing(icons, hasIcon)).toEqual([]);
  });

  it('jede verwendete Illustration ist gezeichnet', () => {
    const used = (collect((key) => key === 'illustration') as { owner: string; value: string }[]).map((r): Ref => [r.owner, r.value]);
    expect(used.length).toBeGreaterThanOrEqual(EVENTS.length + EXPEDITIONS.length);
    expect(missing(used, (v) => (ILLUSTRATION_IDS as string[]).includes(v))).toEqual([]);
  });

  it('jeder im Quelltext genannte Symbolname existiert', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('gfx')).map((f) => join('src', f));
    const pattern = /(['"`])((?:res|gather|prof|tech|talent|troop|crest|happy|building|nav|ui):[a-z0-9_-]+)\1/g;
    const refs: Ref[] = [];
    for (const file of files) for (const m of readFileSync(file, 'utf8').matchAll(pattern)) refs.push([file, m[2]!]);
    expect(refs.length).toBeGreaterThan(50);
    expect(missing(refs, hasIcon)).toEqual([]);
  });

  it('jedes <Icon name="…"> und icon="…" in der Oberfläche nennt ein vorhandenes Symbol', () => {
    const files = readdirSync('src/ui', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => join('src/ui', f));
    const refs: Ref[] = [];
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/<Icon\b[^>]*?\bname="([^"]+)"/g)) refs.push([file, m[1]!]);
      for (const m of source.matchAll(/\bicon="([^"]+)"/g)) refs.push([file, m[1]!]);
    }
    expect(refs.length).toBeGreaterThan(10);
    expect(missing(refs, hasIcon)).toEqual([]);
  });
});

/** Bedingungen dürfen nie mehr verlangen, als das Spiel hergibt. */
describe('Erfüllbarkeit', () => {
  it('jedes Zeitalter bringt neue Bauten, Waren, Rezepte und Technologien', () => {
    for (const { index, name } of AGES) {
      const works = BUILDINGS.filter((b) => b.age === index && !b.region && b.category !== 'decor');
      expect(works.length, name).toBeGreaterThan(index === 0 ? 3 : 1);
      expect(RECIPES.some((r) => Math.max(r.age, BUILDING_MAP[r.building].age) === index), `${name}: Rezept`).toBe(true);
      expect(RESOURCES.some((r) => r.age === index), `${name}: Ware`).toBe(true);
      if (index > 0) expect(TECHS.some((t) => t.age === index), `${name}: Technologie`).toBe(true);
    }
  });

  it('Gebäudestufen und Anzahlen in Bedingungen und Zielen liegen im erlaubten Rahmen', () => {
    const list: { owner: string; r: Requirement }[] = [
      ...QUESTS.flatMap((q) => [...(q.requires ?? []), ...q.objectives.map((o) => ({ metric: o.metric, min: o.target }))].map((r) => ({ owner: q.id, r }))),
      ...AGES.flatMap((a) => a.requirements.map((r) => ({ owner: a.id, r }))),
      ...[...BUILDINGS, ...TECHS, ...RECIPES, ...EVENTS, ...WONDERS].flatMap((d) => (d.requires ?? []).map((r) => ({ owner: d.id, r }))),
    ];
    const tooHigh = list.filter(({ r }) => {
      const id = r.metric.split('.')[2] as keyof typeof BUILDING_MAP;
      if (r.metric.startsWith('building.level.')) return r.min > BUILDING_MAP[id].maxLevel;
      if (r.metric.startsWith('building.count.')) return r.min > Math.max(...(BUILDING_MAP[id].maxCount ?? [Infinity]));
      return false;
    });
    expect(tooHigh.map((t) => `${t.owner}: ${t.r.metric} ≥ ${t.r.min}`)).toEqual([]);
  });
});
