import { useState } from 'react';
import { MILITARY } from '../../game/data/balance-world';
import { TROOP_IDS, TROOP_MAP } from '../../game/data/troops';
import { dismiss, maxRecruits, recruit, recruitBlocker, recruitCost, trainDuration, troopLock, troopStats } from '../../game/systems/military';
import type { Cost, ResourceId, TroopId } from '../../game/types';
import { act, confirm, useGame } from '../../store';
import { duration, long } from '../../utils/format';
import { ActionButton, Button, CostList, Icon, Sheet, Stepper } from '../kit';
import { SceneArt, Trooper } from './art';
import { Layer } from './Layer';
import { costText, Leaf } from './parts';
import css from './map.module.css';

const one = (v: number): string => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });

export function TroopSheet({ id, onClose }: { id: TroopId; onClose: () => void }) {
  const state = useGame(), def = TROOP_MAP[id], have = state.military.troops[id], lock = troopLock(state, id), stats = troopStats(state, id);
  const [wanted, setWanted] = useState(1), [leave, setLeave] = useState(1);
  const max = maxRecruits(state, id), amount = Math.max(1, Math.min(wanted, Math.max(1, max)));
  const feared = TROOP_IDS.filter((t) => TROOP_MAP[t].strongVs === id), going = Math.max(1, Math.min(leave, have));
  const letGo = async () => {
    const back: Cost = {};
    for (const [res, n] of Object.entries(recruitCost(id, going)) as [ResourceId, number][]) if (res !== 'food' && res !== 'gold' && Math.floor(n * MILITARY.dismissRefund) > 0) back[res] = Math.floor(n * MILITARY.dismissRefund);
    const refund = costText(back);
    const yes = await confirm({ title: 'Truppen entlassen?', icon: `troop:${id}`, danger: true, confirm: 'Entlassen', text: `${going} × ${def.name} kehren ins Dorfleben zurück.${refund ? ` Du erhältst ${refund}.` : ' Ausrüstung bleibt keine übrig.'}` });
    if (yes) act((s) => dismiss(s, id, going));
  };
  return (
    <Layer>
      <Sheet title={def.name} sub={lock ? 'Noch nicht verfügbar' : `${long(have)} in der Kaserne`} onClose={onClose}
        footer={<ActionButton variant="primary" icon="ui:sword" blocker={recruitBlocker(state, id, amount)} onClick={() => act((s) => recruit(s, id, amount), { sound: 'place' })}>{amount} × ausheben</ActionButton>}>
        <SceneArt scene="parade" label={`${def.name} auf dem Übungsplatz`} className={css.hero}>
          <span className={css.solo}><Trooper id={id} scale={3} shade={lock !== null} /></span>
        </SceneArt>
        <p className={css.lore}>{def.description}</p>
        <dl className={css.facts}>
          <div><dt>Angriff</dt><dd>{one(stats.attack)}</dd></div>
          <div><dt>Verteidigung</dt><dd>{one(stats.defense)}</dd></div>
          <div><dt>Sold pro Min.</dt><dd><Icon name="res:gold" size={20} />{one(MILITARY.pay[id])}</dd></div>
          <div><dt>Kost pro Min.</dt><dd><Icon name="res:food" size={20} />{one(def.supply)}</dd></div>
        </dl>
        <ul className={css.counter}>
          {def.strongVs && <li><Icon name="ui:up" size={20} />Stark gegen <Icon name={`troop:${def.strongVs}`} size={24} /><b>{TROOP_MAP[def.strongVs].name}</b></li>}
          {feared.map((t) => <li key={t} data-bad><Icon name="ui:down" size={20} />Schwach gegen <Icon name={`troop:${t}`} size={24} /><b>{TROOP_MAP[t].name}</b></li>)}
        </ul>
        <Leaf title="Rekruten ausheben" icon="ui:population" aside={max > 0 ? `höchstens ${long(max)}` : undefined}>
          <div className={css.amount}>
            <Stepper value={amount} min={1} max={Math.max(1, max)} onChange={setWanted} label="Anzahl Rekruten" />
            <Button small disabled={max < 2} onClick={() => setWanted(Math.max(1, Math.floor(max / 2)))}>Hälfte</Button>
            <Button small disabled={max < 2} onClick={() => setWanted(max)}>Alle</Button>
          </div>
          <div className={css.costLine}><span>Kosten</span><CostList cost={recruitCost(id, amount)} have={state.resources} /></div>
          <div className={css.costLine}><span>Ausbildung</span><b>{duration(trainDuration(state, id) * amount)}</b></div>
          <p className={css.muted}>Jeder Rekrut ist ein freier Bewohner und fehlt künftig bei der Arbeit.</p>
        </Leaf>
        {have > 0 && (
          <Leaf title="Entlassen" icon="ui:home">
            <div className={css.amount}>
              <Stepper value={going} min={1} max={have} onChange={setLeave} label="Abschied von" />
              <Button small variant="danger" onClick={() => void letGo()}>{going} × entlassen</Button>
            </div>
          </Leaf>
        )}
      </Sheet>
    </Layer>
  );
}
