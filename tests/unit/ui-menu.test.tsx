// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../../src/game/engine/state';
import { levelGold } from '../../src/game/systems/progression';
import { LogSheet } from '../../src/ui/sheets/LogSheet';
import { SettingsSheet } from '../../src/ui/sheets/SettingsSheet';
import { LevelUpDialog } from '../../src/ui/dialogs/LevelUpDialog';
import { OfflineDialog } from '../../src/ui/dialogs/OfflineDialog';
import { HELP } from '../../src/ui/menu/help';
import { goodsStats, playedSeconds, statGroups } from '../../src/ui/menu/stats';
import { ago, KINGDOM_NAMES, latestSlot, playtime, suggest } from '../../src/ui/menu/text';
import { PRESTIGE } from '../../src/game/data/balance-prestige';
import { settings } from '../../src/store/settings';
import { setGame } from '../../src/store/game';
import { short } from '../../src/utils/format';
import type { OfflineReport, SlotMeta } from '../../src/store';
import type { GameState } from '../../src/game/types';

// jsdom kennt kein scrollIntoView; die Reiter rufen es beim Wechsel auf.
Element.prototype.scrollIntoView = () => undefined;

let state: GameState;
beforeEach(() => {
  state = createGame({ kingdomName: 'Falkenstein', rulerName: 'Mathilda', seed: 7, now: 1_000_000 });
  setGame(state);
});
afterEach(() => {
  cleanup();
  setGame(null);
  settings.set({ music: 0.6, sfx: 0.8, ambience: 0.6, numberFormat: 'short' });
});

describe('Texte', () => {
  it('nennt Zeitpunkte relativ und fällt auf das Datum zurück', () => {
    const now = new Date(2026, 4, 12, 15, 0).getTime();
    expect(ago(now - 20_000, now)).toBe('gerade eben');
    expect(ago(now - 5 * 60_000, now)).toBe('vor 5 Min.');
    expect(ago(new Date(2026, 4, 12, 8, 5).getTime(), now)).toBe('heute, 08:05');
    expect(ago(new Date(2026, 4, 11, 23, 30).getTime(), now)).toBe('gestern, 23:30');
    expect(ago(new Date(2026, 3, 2, 9, 0).getTime(), now)).toBe('02.04.2026');
    expect(ago(now + 5000, now)).toBe('gerade eben');
    expect(playtime(30)).toBe('unter 1 Min.');
  });
  it('schlägt immer einen anderen, erlaubten Namen vor', () => {
    expect(suggest(['A', 'B'], 'A', () => 0)).toBe('B');
    expect(suggest(['A'], 'A')).toBe('A');
    expect(KINGDOM_NAMES.every((n) => n.length <= PRESTIGE.nameLength)).toBe(true);
  });
  it('findet den zuletzt gespielten Stand', () => {
    const slot = (n: number, savedAt: number) => ({ slot: n, savedAt }) as SlotMeta;
    expect(latestSlot([])).toBeNull();
    expect(latestSlot([slot(1, 5), slot(2, 9), slot(3, 7)])?.slot).toBe(2);
  });
  it('die Spielhilfe enthält keine leeren Werte', () => {
    expect(HELP.flatMap((t) => t.lines).join(' ')).not.toMatch(/undefined|NaN|\[object/);
  });
});

describe('Statistik', () => {
  it('blendet Nullen und interne Zähler aus und zählt frühere Dynastien nur auf Wunsch mit', () => {
    Object.assign(state.counters, { taps: 12, 'questReady.x': 1, 'diplomacy.quietUntil': 900, 'produced.wood': 40, 'gathered.wood': 8, 'consumed.wood': 3 });
    Object.assign(state.lifetime, { taps: 100, built: 4, playtime: 500 });
    state.time = 50;
    const now = statGroups(state, 'dynasty');
    expect(now.flatMap((g) => g.rows).map((r) => [r.key, r.value])).toEqual([['taps', 12]]);
    expect(statGroups(state, 'all').flatMap((g) => g.rows).map((r) => [r.key, r.value])).toEqual([['taps', 112], ['built', 4]]);
    expect(goodsStats(state, 'dynasty')).toEqual([{ res: 'wood', made: 40, used: 3, gathered: 8 }]);
    expect(playedSeconds(state, 'all')).toBe(550);
  });
});

describe('Chronik', () => {
  it('filtert nach Tonfall und erklärt leere Ergebnisse', () => {
    state.log = [{ id: 2, at: 0, icon: 'ui:check', text: 'Sieg am Fluss', tone: 'good' }, { id: 1, at: 0, icon: 'gibtsnicht', text: 'Der Markt öffnet', tone: 'neutral' }];
    render(<LogSheet onClose={() => undefined} />);
    expect(screen.getByText('Der Markt öffnet')).toBeTruthy();
    fireEvent.click(screen.getByTestId('filter-good'));
    expect(screen.getByText('Sieg am Fluss')).toBeTruthy();
    expect(screen.queryByText('Der Markt öffnet')).toBeNull();
    fireEvent.click(screen.getByTestId('filter-bad'));
    expect(screen.getByText(/Keine Rückschläge/)).toBeTruthy();
  });
});

describe('Einstellungen', () => {
  it('stellt nach dem Stummschalten die alten Lautstärken wieder her', () => {
    settings.set({ music: 0.3, sfx: 0.5, ambience: 0.1 });
    render(<SettingsSheet onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Ton an' }));
    expect(settings.get()).toMatchObject({ music: 0, sfx: 0, ambience: 0 });
    fireEvent.click(screen.getByRole('switch', { name: 'Ton an' }));
    expect(settings.get()).toMatchObject({ music: 0.3, sfx: 0.5, ambience: 0.1 });
  });
  it('schreibt Zahlen auf Wunsch aus', () => {
    expect(short(48_250)).toBe('48,2K');
    render(<SettingsSheet onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Zahlen ausschreiben' }));
    expect(short(48_250)).toBe('48.250');
  });
});

describe('Dialoge', () => {
  const report: OfflineReport = {
    seconds: 8 * 3600, away: 10 * 3600, capped: true, gains: [{ res: 'wood', amount: 120 }, { res: 'clay', amount: 0.3 }], losses: [], buildings: [], research: [],
    level: { from: 1, to: 1 }, population: { from: 3, to: 5 }, happiness: { from: 60, to: 60 }, events: [{ uid: 99, event: 'weg' }], battles: [], questsReady: [], notices: [], storageFull: ['wood'],
  };
  it('der Bericht nennt Obergrenze, Ertrag und volle Lager, aber keine erledigten Ereignisse', () => {
    const onClose = vi.fn();
    render(<OfflineDialog report={report} onClose={onClose} />);
    expect(screen.getByText(/Mehr als 8 h schafft es ohne dich nicht/)).toBeTruthy();
    expect(screen.getByText('+120')).toBeTruthy();
    expect(screen.queryByText('+0')).toBeNull();
    expect(screen.getByText('Ein Lager ist voll')).toBeTruthy();
    expect(screen.queryByText('Wartet auf dich')).toBeNull();
    fireEvent.click(screen.getByTestId('offline-close'));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('fasst mehrere Levelaufstiege zusammen', () => {
    state.talentPoints = 2;
    render(<LevelUpDialog level={4} from={2} onClose={() => undefined} />);
    expect(screen.getByText('Talentpunkte').previousSibling?.textContent).toBe('+2');
    expect(screen.getByText(`+${short(levelGold(3) + levelGold(4))}`)).toBeTruthy();
    expect(screen.getByTestId('level-talents')).toBeTruthy();
  });
});
