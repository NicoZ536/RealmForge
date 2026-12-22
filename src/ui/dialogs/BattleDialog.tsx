import { useEffect, useRef, useState } from 'react';
import { TROOP_IDS, TROOP_MAP } from '../../game/data/troops';
import type { BattleReport, TroopId } from '../../game/types';
import { act, audio, openScreen, useGame } from '../../store';
import { long } from '../../utils/format';
import { Button, CostList, Dialog, Icon } from '../kit';
import { BattleScene, type BattleCast } from '../map/BattleScene';
import { PowerDuel } from '../map/parts';
import { battleSides, lineup, markReportRead, squadSize } from '../map/queries';
import type { DialogProps } from '../shell/DialogHost';
import css from '../map/map.module.css';

const LINE = 6;

/** Schlachtbericht; der Bericht kann inzwischen aus dem Archiv gefallen sein. */
export function BattleDialog({ report: id, onClose }: DialogProps<'battle'>) {
  const state = useGame(), found = state.military.reports.find((r) => r.id === id) ?? null;
  const close = useRef(onClose), gone = found === null;
  useEffect(() => { close.current = onClose; });
  useEffect(() => { if (gone) close.current(); }, [gone]);
  if (!found) return null;
  const { us, foe, region, raid } = battleSides(state, found);
  const lost = squadSize(found.losses), ours = lineup(us, LINE);
  const battle: BattleCast = { region, us: ours, foe: lineup(foe, LINE), victory: found.victory, fallen: lost === 0 ? 0 : Math.max(1, Math.round((lost / squadSize(us)) * ours.length)) };
  return <Report report={found} battle={battle} raid={raid} onClose={onClose} />;
}

function Report({ report, battle, raid, onClose }: { report: BattleReport; battle: BattleCast; raid: boolean; onClose: () => void }) {
  const [skip, setSkip] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => { act((s) => markReportRead(s, report.id), { silent: true }); }, [report.id]);
  const finish = () => {
    setOver(true);
    audio.play(report.victory ? 'battle_win' : 'battle_lose');
    audio.haptic('heavy');
  };
  const losses = TROOP_IDS.filter((id) => (report.losses[id] ?? 0) > 0);
  // Bei vollem Lager kommt nicht jede Ware an
  const loot = Object.fromEntries(Object.entries(report.gains).filter(([, n]) => n > 0)), looted = Object.keys(loot).length > 0;
  const title = raid ? report.title : report.victory ? 'Sieg' : 'Rückzug';
  return (
    <Dialog label={`Schlachtbericht: ${report.title}`} onClose={() => (over ? onClose() : setSkip(true))}
      hero={(
        <div className={css.battleBox} onClick={() => setSkip(true)}>
          <BattleScene battle={battle} skip={skip} onEnd={finish} label={`Schlachtbild: ${report.title}`} />
          {over && <span className={css.verdict} data-won={report.victory}><Icon name={report.victory ? 'ui:trophy' : 'ui:shield'} size={24} />{title}</span>}
        </div>
      )}
      footer={over
        ? <>
            {!report.victory && <Button icon="ui:sword" onClick={() => { onClose(); openScreen('map', 'military', { view: 'army' }); }}>Zum Heer</Button>}
            <Button variant="primary" onClick={onClose}>Weiter</Button>
          </>
        : <Button icon="ui:arrow-right" onClick={() => setSkip(true)}>Überspringen</Button>}>
      <div className={css.report}>
        <div className={css.reportWait} aria-hidden={over} data-off={over}><Icon name="ui:sword" size={48} /><b>{raid ? 'Räuber greifen die Heimat an' : report.title}</b><span>Die Reihen treffen aufeinander.</span></div>
        <div data-off={!over} aria-hidden={!over}>
          {!raid && <h2 className={css.reportTitle}>{report.title}</h2>}
          <PowerDuel us={report.ourPower} foe={report.enemyPower} usLabel={raid ? 'Verteidigung' : 'Dein Heer'} foeLabel={raid ? 'Angreifer' : 'Feind'} />
          <p className={css.reportText}>{looted ? report.text.split(' Beute: ')[0] : report.text}</p>
          {losses.length > 0 && <div className={css.reportRow}><span>Verwundet</span><Squad ids={losses} counts={report.losses} /></div>}
          {looted && <div className={css.reportRow}><span>Beute</span><CostList cost={loot} /></div>}
        </div>
      </div>
    </Dialog>
  );
}

function Squad({ ids, counts }: { ids: readonly TroopId[]; counts: Partial<Record<TroopId, number>> }) {
  return <span className={css.squad}>{ids.map((id) => <span key={id}><Icon name={`troop:${id}`} size={24} />{long(counts[id] ?? 0)} {TROOP_MAP[id].name}</span>)}</span>;
}
