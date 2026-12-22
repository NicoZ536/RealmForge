// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGES } from '@/game/data/ages';
import { derived, touch } from '@/game/engine/derived';
import { bookGold, capacity, missingText, storageLimit } from '@/game/engine/resources';
import { createGame } from '@/game/engine/state';
import type { Building, BuildingTypeId, GameState, TradeContract } from '@/game/types';
import { ui } from '@/store';
import { setGame } from '@/store/game';
import { FinanceTab } from '@/ui/economy/FinanceTab';
import { analyse } from '@/ui/economy/insight';
import { TradeTab } from '@/ui/economy/TradeTab';
import { advice, storagePlan } from '@/ui/kingdom/logic';
import { AgeSheet } from '@/ui/sheets/AgeSheet';
import { BuildSheet } from '@/ui/sheets/BuildSheet';
import { ResourceSheet } from '@/ui/sheets/ResourceSheet';
import { makeDemo } from '../support/demo';

const fresh = (): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 5, now: 0 });
const add = (s: GameState, type: BuildingTypeId): Building => {
  const b: Building = { ...structuredClone(s.buildings[0]!), uid: s.nextId++, type, level: 1, buildLeft: 0 };
  s.buildings.push(b);
  touch(s);
  return b;
};
/** Alles für das Dorfzeitalter erfüllt, nur das Lager ist zu klein für die Kosten. */
function cramped(): { s: GameState; store: Building } {
  const s = fresh();
  s.buildings.find((b) => b.type === 'townhall')!.level = 3;
  const store = add(s, 'warehouse');
  for (let i = 0; i < 20; i++) add(s, 'hut');
  s.population.total = 60;
  for (const res of ['wood', 'stone', 'food'] as const) s.resources[res] = capacity(s, res);
  s.quests.active = [{ id: 'm_age1', start: [0], targets: [] }];
  return { s, store };
}

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); setGame(null); ui.set({ screen: 'kingdom', tabs: {}, params: {}, sheets: [], dialogs: [], toasts: [] }); });

describe('Zu kleines Lager', () => {
  it('wird als Ursache genannt statt „Es fehlt“', () => {
    const { s } = cramped();
    const cost = AGES[1]!.cost;
    expect(derived(s).capacity.wood).toBeLessThan(cost.wood!);
    expect(storageLimit(s, cost)).toBe('wood');
    expect(missingText(s, cost)).toMatch(/^Dein Lager fasst nur [\d.]+ Holz\. Erweitere es zuerst\.$/);
    expect(missingText(s, { gold: 1e12 })).toContain('Schatzkammer');
    s.resources.stone = 0;
    expect(missingText(s, { stone: 10 })).toBe('Es fehlt: Stein');
  });

  it('führt vom Zeitalter und vom Baumenü zum Lagerhaus', () => {
    const { s, store } = cramped();
    expect(storagePlan(s, 'wood')).toEqual({ type: 'warehouse', uid: store.uid, running: false });
    expect(advice(s, 4).find((a) => a.type === 'warehouse')).toMatchObject({ upgrade: store.uid });
    setGame(s);
    render(<AgeSheet onClose={() => {}} />);
    screen.getByText(/^Dein Lager fasst nur/);
    fireEvent.click(screen.getByText('Lagerhaus ausbauen'));
    expect(ui.get().sheets.at(-1)).toMatchObject({ name: 'building', params: { uid: store.uid } });
  });

  it('meldet einen laufenden Ausbau, statt ihn noch einmal zu empfehlen', () => {
    const { s, store } = cramped();
    store.buildLeft = 30;
    expect(storagePlan(s, 'wood')).toEqual({ type: 'warehouse', uid: store.uid, running: true });
    expect(advice(s, 4).some((a) => a.type === 'warehouse')).toBe(false);
  });
});

describe('Gezeigte Stellen', () => {
  it('hebt im Baumenü den gesuchten Bau hervor und rollt dorthin', () => {
    setGame(fresh());
    const { container } = render(<BuildSheet type="well" onClose={() => {}} />);
    const wanted = container.querySelectorAll('[data-wanted="true"]');
    expect(wanted).toHaveLength(1);
    expect(wanted[0]!.textContent).toContain('Brunnen');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('nennt die Erfahrung eines Auftrags beim Namen', () => {
    const s = makeDemo(fresh(), 4);
    const contract: TradeContract = { id: 1, client: 'Abtei', wants: { wood: 5 }, rewardGold: 10, rewardXp: 87, expiresAt: s.time + 900 };
    s.trade.contracts = [contract];
    setGame(s);
    render(<TradeTab state={s} rates={analyse(s).rates} />);
    fireEvent.click(screen.getByText('Aufträge'));
    screen.getByText(/87 Erfahrung/);
  });

  it('zeichnet den Preisverlauf erst, wenn es einen gibt', () => {
    const s = makeDemo(fresh(), 4);
    setGame(s);
    s.trade.market.bread = { demand: 1, history: [1, 1] };
    const { container, unmount } = render(<ResourceSheet res="bread" onClose={() => {}} />);
    const few = container.querySelectorAll('svg, canvas').length;
    unmount();
    s.trade.market.bread = { demand: 1, history: [1, 1.1, 1, 0.9, 1, 1.2] };
    const more = render(<ResourceSheet res="bread" onClose={() => {}} />).container.querySelectorAll('svg, canvas').length;
    expect(more).toBe(few + 1);
  });

  it('zeigt in den Finanzen das Gold der letzten Stunde nach Anlass', () => {
    const s = makeDemo(fresh(), 4);
    s.economy.goldBook = [];
    setGame(s);
    const { rerender } = render(<FinanceTab state={s} insight={analyse(s)} />);
    screen.getByText(/Noch ist keine Münze geflossen/);
    bookGold(s, 'contract', 500);
    bookGold(s, 'research', -120);
    rerender(<FinanceTab state={s} insight={analyse(s)} />);
    const book = screen.getByTestId('kassenbuch').textContent!;
    expect(book).toMatch(/Aufträge.*\+500.*Forschung.*−120.*Unterm Strich\+380/);
  });
});
