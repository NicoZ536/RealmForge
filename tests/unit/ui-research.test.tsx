// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AGES } from '../../src/game/data/ages';
import { HERITAGES, PERKS } from '../../src/game/data/prestige';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { TALENTS } from '../../src/game/data/talents';
import { TECH_BRANCHES, TECH_MAP, TECHS } from '../../src/game/data/techs';
import { touch } from '../../src/game/engine/derived';
import { createGame } from '../../src/game/engine/state';
import { cancelResearch, startResearch, techCost } from '../../src/game/systems/research';
import type { AgeIndex, GameState, ResourceId, TalentBranch } from '../../src/game/types';
import { hasIcon } from '../../src/gfx/icons';
import { AGE_ICON, HERITAGE_ICON, PERK_ICON, softBreaks, TALENT_ICON, TECH_ICON } from '../../src/ui/research/icons';
import {
  cancelledWith, finishedAges, FOLDED, layoutTree, queueTimes, requirementTarget, shortages, successorName, talentItems, techItems, techStatus, TREE, unlocksOf,
  type TreeItem, type TreeLayout,
} from '../../src/ui/research/model';
import { stepText } from '../../src/ui/research/EffectSteps';
import { PerkGrid, startText } from '../../src/ui/research/Perks';
import { ResearchTree } from '../../src/ui/research/ResearchTree';
import { TalentTree } from '../../src/ui/research/TalentTree';
import { FoundDynasty } from '../../src/ui/research/FoundDynasty';
import { prestigePreview } from '../../src/game/systems/prestige';
import { makeDemo } from '../support/demo';

const fresh = (): GameState => createGame({ kingdomName: 'Falkenau', rulerName: 'Mathilda', seed: 7, now: 1 });
const demo = (age: AgeIndex): GameState => makeDemo(fresh(), age, 5);
const tech = (id: string) => TECH_MAP[id]!;

afterEach(cleanup);

/** Keine Linie darf durch die Platte oder den Namen eines unbeteiligten Knotens laufen. */
function crossings(layout: TreeLayout, items: readonly TreeItem[]): string[] {
  const col = new Map(items.map((i) => [i.id, i.col]));
  return layout.edges.flatMap((e) => layout.nodes
    .filter((n) => n.id !== e.from && n.id !== e.to)
    .filter((n) => {
      const top = n.y, bottom = n.y + TREE.node;
      const down = col.get(n.id) === e.fromCol && e.y0 < bottom && e.y1 > top;
      const across = n.col >= Math.min(e.fromCol, e.toCol) && n.col <= Math.max(e.fromCol, e.toCol) && e.y1 > top && e.y1 < bottom;
      return down || across;
    })
    .map((n) => `${e.from}→${e.to} durch ${n.id}`));
}

describe('Sinnbilder', () => {
  it('kennt für jeden Eintrag ein vorhandenes Icon', () => {
    const check = (ids: string[], icons: Readonly<Record<string, string>>) => ids.filter((id) => !hasIcon(icons[id] ?? ''));
    expect(check(TECHS.map((t) => t.id), TECH_ICON)).toEqual([]);
    expect(check(TALENTS.map((t) => t.id), TALENT_ICON)).toEqual([]);
    expect(check(PERKS.map((t) => t.id), PERK_ICON)).toEqual([]);
    expect(check(HERITAGES.map((t) => t.id), HERITAGE_ICON)).toEqual([]);
    expect(AGE_ICON.filter((i) => !hasIcon(i))).toEqual([]);
    expect(TECHS.flatMap((t) => unlocksOf(t.id)).filter((u) => !hasIcon(u.icon))).toEqual([]);
  });
  it('trennt lange Namen weich, ohne den Text zu ändern', () => {
    expect(softBreaks('Dreifelderwirtschaft')).toBe('Dreifelder\u00ADwirtschaft');
    for (const { name } of [...TECHS, ...TALENTS, ...PERKS]) expect(softBreaks(name).replaceAll('\u00AD', '')).toBe(name);
  });
  it('nennt zu jeder beschriebenen Freischaltung einen Eintrag oder einen Bonus', () => {
    for (const t of TECHS) if (t.unlocks) expect(unlocksOf(t.id).length + t.effects.length, t.id).toBeGreaterThan(0);
    expect(unlocksOf('copper_mining').map((u) => u.name)).toEqual(['Kupfererz fördern', 'Kupfer schmelzen']);
  });
});

describe('Anordnung', () => {
  it.each(TECH_BRANCHES)('legt den Zweig %s ohne Überschneidungen aus', (branch) => {
    const items = techItems(branch);
    const layout = layoutTree(items, new Set());
    expect(layout.nodes).toHaveLength(items.length);
    expect(new Set(layout.nodes.map((n) => `${n.col}:${n.y}`)).size).toBe(items.length);
    expect(crossings(layout, items)).toEqual([]);
    for (const e of layout.edges) expect(e.y0 < e.y1 && e.y1 < e.y2, `${e.from}→${e.to}`).toBe(true);
  });
  it.each(['diligence', 'prosperity', 'wisdom'] as TalentBranch[])('ordnet die Talente des Pfads %s', (branch) => {
    const items = talentItems(branch);
    const layout = layoutTree(items, new Set(), false);
    expect(layout.beams).toEqual([]);
    expect(layout.edges).toHaveLength(items.length - 1);
    expect(crossings(layout, items)).toEqual([]);
  });
  it('klappt fertige Zeitalter ein und zieht Linien vom Balken aus weiter', () => {
    const full = layoutTree(techItems('mining'), new Set());
    const folded = layoutTree(techItems('mining', 1), new Set([FOLDED]));
    expect(folded.height).toBeLessThan(full.height);
    expect(folded.nodes.some((n) => tech(n.id).age === 1)).toBe(false);
    expect(folded.edges.some((e) => e.from === 'open_pits' && e.to === 'copper_mining')).toBe(true);
  });
});

describe('Zustände', () => {
  it('sperrt vor dem Dorfzeitalter alles', () => {
    const state = fresh();
    expect(TECHS.every((t) => techStatus(state, t).kind === 'locked')).toBe(true);
    expect(techStatus(state, tech('flax'))).toEqual({ kind: 'locked', by: 'age' });
  });
  it('unterscheidet möglich, zu teuer, laufend, wartend und erforscht', () => {
    const state = demo(3);
    state.research.done = state.research.done.filter((id) => !['optics', 'heavy_plow', 'banking'].includes(id));
    touch(state);
    // Unabhängig vom Balancing: erst alles im Überfluss, dann genau eine Ware entziehen.
    const plenty = () => { for (const id of RESOURCE_IDS) state.resources[id] = 1e9; };
    plenty();
    expect(techStatus(state, tech('optics')).kind).toBe('ready');
    const [scarce] = Object.keys(techCost(state, 'banking')) as [ResourceId];
    state.resources[scarce] = 0;
    expect(techStatus(state, tech('banking'))).toEqual({ kind: 'poor', missing: scarce });
    plenty();
    expect(techStatus(state, tech('scholasticism'))).toEqual({ kind: 'locked', by: 'age' });
    expect(techStatus(state, tech('writing')).kind).toBe('done');
    expect(startResearch(state, 'optics').ok && startResearch(state, 'heavy_plow').ok).toBe(true);
    expect(techStatus(state, tech('optics'))).toMatchObject({ kind: 'active', progress: 0 });
    expect(techStatus(state, tech('heavy_plow'))).toEqual({ kind: 'queued', place: 1 });
    const [first, second] = queueTimes(state);
    expect(second!.until).toBeCloseTo(first!.left + second!.left);
  });
  it('nennt mit abgebrochene Folgeforschungen wie das Spiel selbst', () => {
    const state = demo(2);
    state.research.done = state.research.done.filter((id) => !['writing', 'arithmetic', 'monastery_schools', 'cartography', 'bookbinding'].includes(id));
    touch(state);
    for (const id of ['writing', 'arithmetic']) {
      for (const res of RESOURCE_IDS) state.resources[res] = 1e9;
      expect(startResearch(state, id).ok).toBe(true);
    }
    expect(cancelledWith(state, 'writing').map((t) => t.id)).toEqual(['arithmetic']);
    cancelResearch(state, 'writing');
    expect(state.research.queue).toEqual([]);
  });
  it('faltet nur abgeschlossene Zeitalter vor offenen', () => {
    const state = fresh();
    expect(finishedAges(state, 'mining')).toEqual([]);
    state.research.done = ['wedge_and_lever', 'open_pits'];
    expect(finishedAges(state, 'mining')).toEqual([1]);
    state.research.done = TECHS.map((t) => t.id);
    expect(finishedAges(state, 'mining')).toEqual([]);
  });
  it('schätzt fehlende Waren und erkennt zu kleine Lager', () => {
    const state = fresh();
    const [gold] = shortages(state, { gold: 1e9 });
    expect(gold).toMatchObject({ res: 'gold', tooSmall: true, eta: null });
    expect(shortages(state, {})).toEqual([]);
  });
  it('führt bei jeder Aufstiegsbedingung irgendwohin', () => {
    const state = demo(4);
    for (const age of AGES) for (const r of age.requirements) expect(requirementTarget(state, r.metric), r.metric).not.toBeNull();
  });
});

describe('Dynastie', () => {
  it('schlägt den nächsten Namen vor', () => {
    expect(successorName('Mathilda', 24)).toBe('Mathilda II.');
    expect(successorName('Mathilda III.', 24)).toBe('Mathilda IV.');
    expect(successorName('Karl IX.', 24)).toBe('Karl X.');
    expect(successorName('  ', 24)).toBe('');
    expect(successorName('Maximiliane von Hohenfels', 24).length).toBeLessThanOrEqual(24);
  });
  it('verspricht nichts mehr zu vergeben, wenn alle Vermächtnisse erworben sind', () => {
    const state = fresh();
    state.prestige.points = state.prestige.totalPoints = 37;
    const { rerender } = render(<PerkGrid state={state} selected={PERKS[0]!.id} onSelect={() => undefined} />);
    screen.getByText(/^37 Vermächtnispunkte zu vergeben/);
    for (const p of PERKS) state.prestige.perks[p.id] = p.maxRank;
    rerender(<PerkGrid state={state} selected={PERKS[0]!.id} onSelect={() => undefined} />);
    screen.getByText(/^Alle Vermächtnisse sind erworben/);
    expect(screen.queryByText(/zu vergeben/)).toBeNull();
  });
  it('beschreibt Startvorteile je Rang', () => {
    expect(startText(PERKS.find((p) => p.id === 'handed_down')!, 2)).toBe('Zum Start: Flachsanbau, Köhlerei');
    expect(startText(PERKS.find((p) => p.id === 'full_coffers')!, 2)).toContain('240 Gold');
    expect(startText(PERKS.find((p) => p.id === 'heir_labour')!, 2)).toBeNull();
  });
  it('stellt die Wirkung vor und nach dem nächsten Rang gegenüber', () => {
    expect(stepText({ mod: 'gather.all', add: 0.15 }, 0)).toBe('+15 % Sammelertrag');
    expect(stepText({ mod: 'gather.all', add: 0.15 }, 2)).toBe('+30 % → +45 % Sammelertrag');
  });
  it('lässt eine Erbschaft wählen und sperrt sie vor der Krone', () => {
    const early = demo(2), late = demo(5);
    const draft = { rulerName: 'Mathilda II.', kingdomName: 'Falkenau', heritage: null };
    const onChange = vi.fn();
    const { unmount } = render(<FoundDynasty state={early} preview={prestigePreview(early)} draft={draft} onChange={onChange} />);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    unmount();
    render(<FoundDynasty state={late} preview={prestigePreview(late)} draft={draft} onChange={onChange} />);
    const options = screen.getAllByRole('radio');
    expect(options).toHaveLength(3);
    fireEvent.click(options[1]!);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ heritage: expect.any(String) }));
  });
});

describe('Bäume', () => {
  it('beschriftet jede Technologie mit Name und Zustand', () => {
    const state = demo(2);
    render(<ResearchTree state={state} />);
    fireEvent.click(screen.getByRole('tab', { name: /^Bergbau/ }));
    expect(screen.getByRole('button', { name: 'Hochofen: Zeitalter noch nicht erreicht' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Keil und Hebel/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Dorfzeitalter bis Mittelalter/ }));
    expect(screen.getByRole('button', { name: 'Keil und Hebel: Erforscht' })).toBeTruthy();
  });
  it('zeigt beim Antippen eines Talents Rang und Sperrgrund', () => {
    const state = demo(2);
    render(<TalentTree state={state} />);
    fireEvent.click(screen.getByRole('button', { name: /^Geübter Blick/ }));
    expect(screen.getByText('Benötigt „Kräftige Hände“')).toBeTruthy();
  });
});
