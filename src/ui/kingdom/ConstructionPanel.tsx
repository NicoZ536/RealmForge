import { BUILDING_MAP } from '../../game/data/buildings';
import { derived } from '../../game/engine/derived';
import { cancelConstruction, constructionQueue, helpBuild } from '../../game/systems/buildings';
import type { Building } from '../../game/types';
import { act, confirm, useGame } from '../../store';
import { duration } from '../../utils/format';
import { Button, ProgressBar } from '../kit';
import { kick } from './stage';
import { useRawTouch } from './useRawTouch';
import css from './building.module.css';

/** Laufender Neubau oder Ausbau: Fortschritt, Mithelfen durch schnelles Tippen, Abbruch mit voller Erstattung. */
export function ConstructionPanel({ b, onClose }: { b: Building; onClose: () => void }) {
  const state = useGame();
  const keys = useRawTouch<HTMLDivElement>();
  const place = constructionQueue(state).indexOf(b);
  const waiting = place >= derived(state).builderSlots;
  const isNew = b.level === 0;
  const name = BUILDING_MAP[b.type].name;
  const help = (el: HTMLElement) => {
    if (act((s) => helpBuild(s, b.uid), { save: false, sound: 'gather_wood' }).ok) kick(el.querySelector('img'));
  };
  const cancel = async () => {
    const ok = await confirm({
      title: isNew ? 'Bau abbrechen?' : 'Ausbau abbrechen?', confirm: 'Bau abbrechen', cancel: 'Weiterbauen', danger: true, icon: 'ui:builder',
      text: `${isNew ? `${name} wird nicht errichtet.` : `${name} bleibt auf Stufe ${b.level}.`} Du bekommst alle Rohstoffe zurück, soweit dein Lager Platz hat.`,
    });
    if (ok && act((s) => cancelConstruction(s, b.uid)).ok && isNew) onClose();
  };
  return (
    <div className={css.work}>
      <ProgressBar smooth tone="gold" value={b.buildTotal > 0 ? 1 - b.buildLeft / b.buildTotal : 0}
        label={waiting ? `Platz ${place + 1} in der Schlange, dann ${duration(b.buildLeft)}` : `${isNew ? 'Fertig' : `Stufe ${b.level + 1}`} in ${duration(b.buildLeft)}`} />
      <div className={css.keys} ref={keys}>
        {!waiting && (
          <Button variant="primary" icon="ui:hammer" data-raw data-testid="help" sub="−1 Sekunde je Schlag"
            onPointerDown={(e) => { if (e.button === 0) help(e.currentTarget); }} onClick={(e) => { if (e.detail === 0) help(e.currentTarget); }}>Mithelfen</Button>
        )}
        <Button icon="ui:close" onClick={() => void cancel()} data-testid="cancel-build">Abbrechen</Button>
      </div>
    </div>
  );
}
