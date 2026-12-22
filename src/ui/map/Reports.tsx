import { useState } from 'react';
import { markReportsRead } from '../../game/systems/military';
import type { GameState } from '../../game/types';
import { act } from '../../store';
import { duration, long } from '../../utils/format';
import { BattleDialog } from '../dialogs/BattleDialog';
import { Button, Empty, Icon } from '../kit';
import { Layer } from './Layer';
import css from './map.module.css';

export function Reports({ state }: { state: GameState }) {
  const [open, setOpen] = useState<number | null>(null);
  const { reports } = state.military;
  if (reports.length === 0) return <Empty icon="ui:scroll">Noch keine Schlacht geschlagen. Berichte von Feldzügen und Überfällen landen hier.</Empty>;
  return (
    <>
      {reports.some((r) => !r.read) && <Button block icon="ui:check" onClick={() => act((s) => { markReportsRead(s); return { ok: true, value: undefined }; })}>Alle als gelesen markieren</Button>}
      <ul className={css.reports}>
        {reports.map((r) => (
          <li key={r.id}>
            <button type="button" className={css.row} data-unread={!r.read} onClick={() => setOpen(r.id)}>
              <Icon name={r.victory ? 'ui:trophy' : 'ui:shield'} size={32} />
              <span className={css.rowText}><b>{r.title}</b><span>vor {duration(Math.max(1, state.time - r.at))} · {long(r.ourPower)} gegen {long(r.enemyPower)}</span></span>
              <b className={r.victory ? 'k-good' : 'k-bad'}>{r.victory ? 'Sieg' : 'Verloren'}</b>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Layer><BattleDialog key={open} report={open} onClose={() => setOpen(null)} /></Layer>}
    </>
  );
}
