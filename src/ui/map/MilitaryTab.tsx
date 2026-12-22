import { useState } from 'react';
import { AGES } from '../../game/data/ages';
import { EQUIPMENT, MILITARY, RAID } from '../../game/data/balance-world';
import { TROOP_IDS, TROOP_MAP } from '../../game/data/troops';
import { buildBlocker } from '../../game/systems/buildings';
import {
  armyPower, cancelTraining, equipmentBlocker, equipmentCost, militaryUpkeepPerMinute, raidForecast, trainDuration, troopCapacity, troopCount, troopLock, troopSupplyPerMinute, upgradeEquipment,
} from '../../game/systems/military';
import type { GameState, TroopId } from '../../game/types';
import { act, beginBuild, confirm, useUi } from '../../store';
import { duration, long, percent } from '../../utils/format';
import { ActionButton, CostList, Empty, Icon, IconButton, Pill, ProgressBar, Section } from '../kit';
import { SceneArt, Trooper } from './art';
import { Campaigns } from './Campaigns';
import { Leaf, NeedList, Pips, PowerDuel } from './parts';
import { barracksLevel } from './queries';
import { Reports } from './Reports';
import { TroopSheet } from './TroopSheet';
import css from './map.module.css';

type View = 'army' | 'campaigns' | 'reports';
const VIEWS: readonly { id: View; label: string }[] = [{ id: 'army', label: 'Heer' }, { id: 'campaigns', label: 'Feldzüge' }, { id: 'reports', label: 'Berichte' }];
type Jump = Readonly<Record<string, string | number>>;
const viewOf = (jump: Jump): View | undefined => VIEWS.find((v) => v.id === jump.view)?.id;
const planOf = (jump: Jump): string | null => (typeof jump.expedition === 'string' ? jump.expedition : null);

export function MilitaryTab({ state }: { state: GameState }) {
  const params = useUi((s) => s.params);
  const [jump, setJump] = useState(params);
  const [view, setView] = useState<View>(viewOf(params) ?? 'army');
  const [plan, setPlan] = useState<string | null>(planOf(params));
  // Ein Sprung von anderswo (z. B. aus dem Regionenblatt) wählt Bereich und Feldzug vor.
  if (jump !== params) {
    setJump(params);
    const next = viewOf(params);
    if (next) { setView(next); setPlan(planOf(params)); }
  }
  const unread = state.military.reports.filter((r) => !r.read).length, soldiers = troopCount(state);
  if (barracksLevel(state) === 0 && soldiers === 0 && state.military.reports.length === 0) return <Unarmed state={state} />;
  return (
    <>
      <div className={css.segments} role="group" aria-label="Bereich">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={v.id === view} onClick={() => setView(v.id)}>
            {v.label}{v.id === 'reports' && unread > 0 && <i>{unread}</i>}{v.id === 'campaigns' && state.military.expedition && <Icon name="ui:expedition" size={16} title="Heer unterwegs" />}
          </button>
        ))}
      </div>
      {view === 'army' && <Army state={state} />}
      {view === 'campaigns' && <Campaigns state={state} plan={plan} onPlan={setPlan} />}
      {view === 'reports' && <Reports state={state} />}
    </>
  );
}

function BuildBarracks({ state }: { state: GameState }) {
  const site = state.buildings.find((b) => b.type === 'barracks');
  if (site) return <Pill icon="ui:hammer">Die Kaserne wird gerade gebaut</Pill>;
  return <ActionButton variant="primary" icon="building:barracks" blocker={buildBlocker(state, 'barracks')} onClick={() => beginBuild('barracks')}>Kaserne bauen</ActionButton>;
}

/** Bevor die erste Kaserne steht. */
function Unarmed({ state }: { state: GameState }) {
  return (
    <>
      <SceneArt scene="parade" label="Leerer Übungsplatz" className={css.parade}>
        <div className={css.ranks} aria-hidden>{TROOP_IDS.map((id) => <span key={id} className={css.rank}><Trooper id={id} shade /></span>)}</div>
      </SceneArt>
      <Leaf title="Noch schützt dich niemand" icon="ui:sword">
        <p>In der Kaserne werden Bewohner zu Soldaten. Sie halten Räuber fern, sichern neue Regionen und bringen Beute von Feldzügen heim.</p>
        <NeedList list={[{ text: `Zeitalter: ${AGES[RAID.fromAge]?.name}`, met: state.age >= RAID.fromAge }, { text: 'Kaserne gebaut', met: false }]} />
        {state.age >= RAID.fromAge && <BuildBarracks state={state} />}
      </Leaf>
      {state.age >= RAID.fromAge && <HomeGuard state={state} />}
      <Section title="Truppen späterer Tage" icon="ui:shield">
        <ul>{TROOP_IDS.map((id) => <li key={id} className={css.later}><Icon name={`troop:${id}`} size={32} /><span className={css.rowText}><b>{TROOP_MAP[id].name}</b><span>{troopLock(state, id) ?? 'Sobald die Kaserne steht'}</span></span></li>)}</ul>
      </Section>
    </>
  );
}

function Army({ state }: { state: GameState }) {
  const [troop, setTroop] = useState<TroopId | null>(null);
  const { military } = state, count = troopCount(state), room = troopCapacity(state);
  return (
    <>
      <SceneArt scene="parade" className={css.parade}>
        <div className={css.ranks}>
          {TROOP_IDS.map((id) => {
            const lock = troopLock(state, id), n = military.troops[id];
            return (
              <button key={id} type="button" className={css.rank} aria-label={`${TROOP_MAP[id].name}: ${lock ?? `${n} in der Kaserne`}`} onClick={() => setTroop(id)}>
                <Trooper id={id} shade={lock !== null || n === 0} />
                <span className={css.rankCount} data-off={n === 0}>{lock ? <Icon name="ui:lock" size={16} /> : long(n)}</span>
              </button>
            );
          })}
        </div>
      </SceneArt>
      <dl className={css.facts}>
        <div><dt>Heeresstärke</dt><dd>{long(armyPower(state))}</dd></div>
        <div><dt>Plätze</dt><dd>{count}/{room}</dd></div>
        <div><dt>Sold pro Min.</dt><dd><Icon name="res:gold" size={20} />{long(militaryUpkeepPerMinute(state))}</dd></div>
        <div><dt>Kost pro Min.</dt><dd><Icon name="res:food" size={20} />{long(troopSupplyPerMinute(state))}</dd></div>
      </dl>
      {barracksLevel(state) === 0 && <Leaf title="Ohne Kaserne keine Rekruten" icon="ui:warning"><BuildBarracks state={state} /></Leaf>}
      <Section title="Truppen" icon="ui:sword" aside="Antippen zum Ausheben">
        <ul>
          {TROOP_IDS.map((id) => {
            const def = TROOP_MAP[id], lock = troopLock(state, id);
            return (
              <li key={id}>
                <button type="button" className={css.row} onClick={() => setTroop(id)}>
                  <Icon name={`troop:${id}`} size={48} />
                  <span className={css.rowText}><b>{def.name}</b><span>{lock ?? (def.strongVs ? `Stark gegen ${TROOP_MAP[def.strongVs].name}` : '')}</span></span>
                  {lock ? <Icon name="ui:lock" size={20} /> : <><b className={css.rowCount}>{long(military.troops[id])}</b><Icon name="ui:arrow-right" size={20} /></>}
                </button>
              </li>
            );
          })}
        </ul>
      </Section>
      <Training state={state} />
      <Armory state={state} />
      <HomeGuard state={state} />
      {troop && <TroopSheet id={troop} onClose={() => setTroop(null)} />}
    </>
  );
}

function Training({ state }: { state: GameState }) {
  const { training } = state.military;
  const cancel = async (index: number) => {
    const order = training[index];
    if (!order) return;
    const yes = await confirm({ title: 'Ausbildung abbrechen?', icon: `troop:${order.troop}`, confirm: 'Abbrechen', cancel: 'Weiter ausbilden', danger: true, text: `${order.count} × ${TROOP_MAP[order.troop].name}: Die Rekruten gehen heim, alle Kosten kommen zurück.` });
    // Während der Rückfrage kann der Auftrag aufgerückt sein
    if (yes) act((s) => cancelTraining(s, s.military.training.indexOf(order)));
  };
  return (
    <Section title="Übungsplatz" icon="ui:queue" aside={`${training.length} von ${MILITARY.maxQueue} Aufträgen`}>
      {training.length === 0 ? <Empty icon="ui:shield">Gerade übt niemand. Tippe eine Truppe an, um Rekruten auszuheben.</Empty> : (
        <ul>
          {training.map((order, i) => {
            const each = trainDuration(state, order.troop), speed = TROOP_MAP[order.troop].trainTime / each, left = order.left / speed;
            return (
              <li key={`${order.troop}${i}`} className={css.order}>
                <Icon name={`troop:${order.troop}`} size={32} />
                <div>
                  <b>{order.count} × {TROOP_MAP[order.troop].name}</b>
                  {i === 0 ? <ProgressBar value={1 - left / each} tone="blue" smooth label={`nächster in ${duration(left)}`} /> : <span className="k-hint">wartet, dauert {duration(left + (order.count - 1) * each)}</span>}
                </div>
                <IconButton icon="ui:close" label={`Ausbildung ${TROOP_MAP[order.troop].name} abbrechen`} onClick={() => void cancel(i)} />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function Armory({ state }: { state: GameState }) {
  const level = state.military.equipment, done = level >= EQUIPMENT.max;
  return (
    <Leaf title="Waffenkammer" icon="building:smithy" aside={<Pips value={level} max={EQUIPMENT.max} label="Ausrüstung" />}>
      <p>{level > 0 ? <>Deine Truppen kämpfen mit <b>+{percent(level * EQUIPMENT.bonus)}</b> Kraft.</> : 'Noch kämpfen alle mit dem, was sie von zu Hause mitbrachten.'} {!done && <>Jede Stufe bringt <b>+{percent(EQUIPMENT.bonus)}</b>.</>}</p>
      {done ? <Pill tone="gold" icon="ui:check">Meisterhaft gerüstet</Pill> : (
        <>
          <div className={css.costLine}><span>Stufe {level + 1}</span><CostList cost={equipmentCost(state)} have={state.resources} /></div>
          <ActionButton icon="ui:upgrade" blocker={equipmentBlocker(state)} onClick={() => act(upgradeEquipment, { sound: 'upgrade' })}>Ausrüstung verbessern</ActionButton>
        </>
      )}
    </Leaf>
  );
}

function HomeGuard({ state }: { state: GameState }) {
  const cast = raidForecast(state);
  if (!cast.active) return null;
  const { defense } = cast, away = state.military.expedition !== null;
  return (
    <Leaf title="Schutz der Heimat" icon="ui:shield" tone={cast.warned ? 'bad' : undefined} aside={cast.warned ? `Überfall in ${duration(cast.secondsLeft)}` : 'kein Überfall in Sicht'}>
      <PowerDuel us={defense.total} foe={cast.strength} usLabel="Verteidigung" foeLabel="Erwartete Räuber" />
      <p><b>{cast.outlook}.</b>{away && ' Das ausgesandte Heer fehlt hier.'}</p>
      <dl className={css.sum}>
        <div><dt>Sicherheit im Reich</dt><dd>{long(defense.security)}</dd></div>
        <div><dt>Truppen daheim</dt><dd>{long(defense.troops)}</dd></div>
        <div><dt>Außenposten</dt><dd>{long(defense.outposts)}</dd></div>
      </dl>
      <p className={css.muted}>Volle Lager locken stärkere Räuber an. Gelingt ein Überfall, verschwindet ein kleiner Teil deiner Vorräte.</p>
    </Leaf>
  );
}
