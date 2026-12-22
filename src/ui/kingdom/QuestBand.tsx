import { claimableCount, claimQuest, mainQuest } from '../../game/systems/quests';
import { entries } from '../../game/engine/resources';
import { RESOURCE_MAP } from '../../game/data/resources';
import { act, openSheet, useGame } from '../../store';
import { short } from '../../utils/format';
import { Button, Icon } from '../kit';
import { stage } from './stage';
import css from './kingdom.module.css';

/** Holt die Belohnung ab und lässt sie über der Karte aufsteigen. */
function claim(id: string): void {
  const result = act((s) => claimQuest(s, id));
  const { scene } = stage;
  if (!result.ok || !scene) return;
  const gains = entries(result.value.resources).filter(([, n]) => n >= 1).map(([res, n]) => `+${short(n)} ${RESOURCE_MAP[res].name}`);
  if (result.value.xp > 0) gains.push(`+${short(result.value.xp)} Erfahrung`);
  const x = document.documentElement.clientWidth / 2;
  gains.forEach((text, i) => scene.spawnFloat(text, { x: Math.min(x, 200), y: 190 + i * 28 }, 'gold'));
  scene.burst('coins', { x: Math.min(x, 200), y: 170 });
}

/** Schmales Band mit der aktuellen Hauptaufgabe; ist sie erfüllt, lässt sich die Belohnung gleich hier abholen. */
export function QuestBand() {
  const state = useGame();
  const main = mainQuest(state);
  const ready = claimableCount(state);
  const open = main?.progress.objectives.find((o) => !o.done) ?? main?.progress.objectives[0];
  const done = main?.progress.done ?? false;
  // Weitere abholbereite Belohnungen neben der Hauptaufgabe.
  const others = ready - (done ? 1 : 0);
  const share = open ? Math.min(1, open.value / Math.max(1, open.target)) : 0;

  return (
    <div className={css.band} data-done={done}>
      <button type="button" className={css.bandMain} data-testid="quest-band" onClick={() => openSheet('quests', { tab: main ? 'active' : 'daily' })}
        aria-label={main ? `Aufgabe: ${main.def.name}. Alle Aufgaben öffnen` : 'Alle Aufgaben öffnen'}>
        <span className={css.bandIcon}>
          <Icon name="ui:quest" size={32} />
          {others > 0 && <span className="k-dot" aria-label={`${others} Belohnungen abholbereit`}>{others > 9 ? '9+' : others}</span>}
        </span>
        <span className={css.bandText}>
          <b>{main ? main.def.name : 'Aufgaben'}</b>
          {done ? <span>Geschafft! Hol dir deine Belohnung</span>
            : open ? <span>{open.label} <i>{open.target > 1 && `${short(open.value)}/${short(open.target)}`}</i></span>
              : <span>{others > 0 ? 'Belohnungen warten auf dich' : 'Tages- und Wochenaufgaben ansehen'}</span>}
        </span>
      </button>
      {done && main && <Button variant="gold" small className={css.claim} data-testid="quest-claim" onClick={() => claim(main.def.id)}>Abholen</Button>}
      {!done && open && <span className={css.bandBar} aria-hidden><i style={{ transform: `scaleX(${share})` }} /></span>}
    </div>
  );
}
