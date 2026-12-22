import { derived } from '../../game/engine/derived';
import type { GameState } from '../../game/types';
import { freeCitizens } from '../../game/systems/population';
import { claimableCount } from '../../game/systems/quests';
import { openScreen, closeAllSheets, useGame, useUi, type ScreenId } from '../../store';
import { Icon } from '../kit';

const ITEMS: readonly { id: ScreenId; label: string }[] = [
  { id: 'kingdom', label: 'Reich' },
  { id: 'economy', label: 'Wirtschaft' },
  { id: 'population', label: 'Volk' },
  { id: 'research', label: 'Forschung' },
  { id: 'map', label: 'Karte' },
];
const FULL_NAMES: Record<ScreenId, string> = { kingdom: 'Königreich', economy: 'Wirtschaft', population: 'Bevölkerung', research: 'Forschung', map: 'Karte' };

/** Zahl der Dinge, die auf dem jeweiligen Bildschirm auf den Spieler warten. */
function badges(state: GameState): Record<ScreenId, number> {
  const d = derived(state);
  const hasLibrary = state.buildings.some((b) => b.type === 'library' && b.level > 0);
  return {
    kingdom: claimableCount(state) + state.events.pending.length,
    economy: 0,
    population: Math.min(freeCitizens(state), Math.max(0, d.slots - d.assigned)),
    research: state.talentPoints + (hasLibrary && state.research.queue.length === 0 ? 1 : 0),
    map: state.military.reports.filter((r) => !r.read).length,
  };
}

export function BottomNav() {
  const state = useGame();
  const screen = useUi((s) => s.screen);
  const counts = badges(state);
  return (
    <nav className="nav" aria-label="Hauptnavigation">
      {ITEMS.map((item) => (
        <button key={item.id} type="button" className="nav__item" aria-current={screen === item.id ? 'page' : undefined} aria-label={FULL_NAMES[item.id]} data-testid={`nav-${item.id}`}
          onClick={() => (screen === item.id ? closeAllSheets() : openScreen(item.id))}>
          <Icon name={`nav:${item.id}`} size={28} />
          {item.label}
          {counts[item.id] > 0 && <span className="k-dot">{counts[item.id] > 9 ? '9+' : counts[item.id]}</span>}
        </button>
      ))}
    </nav>
  );
}
