import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/game/data/balance';
import { RESOURCE_IDS } from '@/game/data/resources';
import { TECHS } from '@/game/data/techs';
import { bookGold, capacity, gain, spend } from '@/game/engine/resources';
import { tick } from '@/game/engine/simulate';
import { createGame } from '@/game/engine/state';
import { upgradeBuilding } from '@/game/systems/buildings';
import { holdFestival } from '@/game/systems/population';
import { startResearch } from '@/game/systems/research';
import { fulfillContract, sell } from '@/game/systems/trade';
import type { GameState } from '@/game/types';
import { validateState } from '@/services/validate';
import { hourBook } from '@/ui/economy/insight';
import { hasIcon } from '@/gfx/icons';
import { makeDemo } from '../support/demo';

const fresh = (): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 11, now: 0 });

describe('Kassenbuch', () => {
  it('erklärt jede Goldbewegung: Einnahmen minus Ausgaben ergeben die Veränderung des Bestands', () => {
    const s = makeDemo(fresh(), 4);
    for (const res of RESOURCE_IDS) s.resources[res] = capacity(s, res) * (res === 'gold' ? 0.5 : 0.9);
    s.economy.goldBook = [];
    const before = s.resources.gold;
    for (let i = 0; i < 900; i++) {
      tick(s);
      if (i === 100) { sell(s, 'wood', 200); holdFestival(s); }
      if (i === 200) expect(s.buildings.filter((b) => upgradeBuilding(s, b.uid).ok).length).toBeGreaterThan(0);
      if (i === 300) for (const t of TECHS) if (startResearch(s, t.id).ok) break;
      if (i % 200 === 199) for (const c of s.trade.contracts.slice()) fulfillContract(s, c.id);
    }
    const book = hourBook(s);
    expect(book.earned - book.spent).toBeCloseTo(s.resources.gold - before, 0);
    expect(book.income.map((l) => l.id)).toEqual(expect.arrayContaining(['taxes', 'trade']));
    expect(book.expense.map((l) => l.id)).toEqual(expect.arrayContaining(['wages', 'upkeep', 'build', 'research', 'people']));
    // Nichts bleibt ohne Anlass, und jeder Posten hat ein Bild.
    expect([...book.income, ...book.expense].filter((l) => l.id === 'other' || !hasIcon(l.icon))).toEqual([]);
  });

  it('bucht bei voller Schatzkammer nur, was wirklich ankommt', () => {
    const s = fresh();
    s.resources.gold = 0;
    const stored = gain(s, 'gold', 1e9, 'reward');
    expect(hourBook(s).income).toMatchObject([{ id: 'reward', amount: stored }]);
    expect(spend(s, { gold: 5, wood: 1e9 }, 'build')).toBe(false);
    expect(hourBook(s).expense).toEqual([]);
  });

  it('vergisst Buchungen nach einer Stunde und bleibt klein', () => {
    const s = fresh();
    bookGold(s, 'trade', 50);
    s.time += ECONOMY.bookPage * ECONOMY.bookPages;
    // Auch ohne neue Buchung zählt die alte Seite nicht mehr.
    expect(hourBook(s).income).toEqual([]);
    for (let i = 0; i < 40; i++) { bookGold(s, 'build', -1); s.time += ECONOMY.bookPage; }
    expect(s.economy.goldBook.length).toBeLessThanOrEqual(ECONOMY.bookPages);
  });

  it('ergänzt alte Spielstände und verwirft unlesbare Seiten', () => {
    const old = structuredClone(fresh()) as GameState;
    delete (old.economy as Partial<GameState['economy']>).goldBook;
    expect(validateState(old).state.economy.goldBook).toEqual([]);
    const odd = structuredClone(fresh()) as GameState;
    odd.economy.goldBook = [{ at: 0, income: { trade: 5 }, expense: {} }, { at: 0, income: { trade: -5 }, expense: {} }, 7 as never];
    const { goldBook } = validateState(odd).state.economy;
    expect(goldBook[0]).toEqual({ at: 0, income: { trade: 5 }, expense: {} });
    for (const page of goldBook) for (const side of [page.income, page.expense]) for (const v of Object.values(side)) expect(v).toBeGreaterThanOrEqual(0);
  });
});
