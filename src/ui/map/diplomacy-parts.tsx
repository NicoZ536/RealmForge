import { CONFLICT, DIPLOMACY, MISSIONS } from '../../game/data/balance-diplomacy';
import { KINGDOM_MAP } from '../../game/data/kingdoms';
import { conflictForecast, missionBlocker, missionCost, missionGain, payDemand, refuseDemand, relationLabel, startMission } from '../../game/systems/diplomacy';
import { canAfford, missingText } from '../../game/engine/resources';
import type { GameState, KingdomId, KingdomState } from '../../game/types';
import { act, confirm } from '../../store';
import { duration } from '../../utils/format';
import { ActionButton, CostList, ProgressBar } from '../kit';
import { costText, Leaf, PowerDuel } from './parts';
import css from './map.module.css';

export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m])) as Record<NonNullable<KingdomState['mission']>['type'], (typeof MISSIONS)[number]>;

/** Beziehung als Messlatte von Feindschaft bis Freundschaft, mit den Schwellen für Vertrag und Bündnis. */
export function RelationMeter({ relation, marks }: { relation: number; marks?: boolean }) {
  const at = (v: number) => `${(v + 100) / 2}%`, value = Math.round(relation);
  return (
    <div className={css.relation}>
      <div className={css.relationHead}><span>{relationLabel(relation)}</span><b data-tone={value >= 10 ? 'good' : value <= -10 ? 'bad' : undefined}>{value > 0 ? '+' : value < 0 ? '−' : ''}{Math.abs(value)}</b></div>
      <div className={css.relationBar} role="meter" aria-label="Beziehung" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={value}>
        <i className={css.relationMark} style={{ left: at(DIPLOMACY.treatyRelation) }} /><i className={css.relationMark} style={{ left: at(DIPLOMACY.allianceRelation) }} />
        <i className={css.relationPin} style={{ left: at(Math.max(-98, Math.min(98, relation))) }} />
      </div>
      {marks && (
        <div className={css.relationLegend} aria-hidden>
          <span style={{ left: at(DIPLOMACY.treatyRelation) }}>Vertrag</span><span style={{ left: at(DIPLOMACY.allianceRelation) }}>Bündnis</span>
        </div>
      )}
    </div>
  );
}

export function MissionProgress({ mission }: { mission: NonNullable<KingdomState['mission']> }) {
  const def = MISSION_BY_ID[mission.type];
  return <ProgressBar value={1 - mission.left / def.duration} tone="purple" smooth label={`${def.name} · noch ${duration(mission.left)}`} />;
}

/** Offene Forderung mit allen Auswegen und ihren Folgen. */
export function ConflictPanel({ state, id }: { state: GameState; id: KingdomId }) {
  const kingdom = state.kingdoms[id], { conflict } = kingdom, forecast = conflictForecast(state, id);
  if (!conflict || !forecast) return null;
  const def = KINGDOM_MAP[id], mediation = MISSION_BY_ID.mediation, talking = kingdom.mission?.type === 'mediation';
  const refuse = async () => {
    const yes = await confirm({
      title: 'Forderung ablehnen?', icon: forecast.wins ? 'ui:shield' : 'ui:warning', danger: !forecast.wins, confirm: 'Ablehnen',
      text: forecast.wins ? forecast.text : `${forecast.text} Zurzeit wären das ${costText(forecast.losses)}.`,
    });
    if (yes) act((s) => refuseDemand(s, id));
  };
  return (
    <Leaf title={`${def.ruler} fordert Tribut`} icon="ui:warning" tone="bad" aside={talking ? 'Ultimatum ruht' : `noch ${duration(conflict.deadline - state.time)}`}>
      <div className={css.costLine}><span>Forderung</span><CostList cost={conflict.demand} have={state.resources} /></div>
      <PowerDuel us={forecast.ourPower} foe={forecast.theirPower} foeLabel={def.name} />
      <p>{forecast.wins ? 'Weigerst du dich, ziehen sie ab: Dein Heer ist ihnen gewachsen.' : `Weigerst du dich, plündern sie bis zu ${CONFLICT.lossShare * 100} % deines Goldes und der geforderten Waren.`} Läuft die Frist ab, gilt das als Weigerung.</p>
      {talking && kingdom.mission && <MissionProgress mission={kingdom.mission} />}
      {/* Solange die Unterhändler verhandeln, ist weder Zahlen noch Ablehnen möglich. */}
      {!talking && (
        <div className={css.choices}>
          <ActionButton icon="ui:coins" blocker={canAfford(state, conflict.demand) ? null : missingText(state, conflict.demand)} onClick={() => act((s) => payDemand(s, id), { sound: 'coins' })}>Zahlen</ActionButton>
          <ActionButton variant={forecast.wins ? 'primary' : 'danger'} icon="ui:shield" blocker={null} onClick={() => void refuse()}>Ablehnen</ActionButton>
        </div>
      )}
      {!talking && (
        <div className={css.offer}>
          <p><b>{mediation.name}</b> {mediation.description}</p>
          <div className={css.costLine}><span>{duration(mediation.duration)}<br /><small>Beziehung +{missionGain(state, 'mediation').toLocaleString('de-DE', { maximumFractionDigits: 1 })}</small></span><CostList cost={missionCost(state, 'mediation')} have={state.resources} /></div>
          <ActionButton icon="ui:chat" blocker={missionBlocker(state, id, 'mediation')} onClick={() => act((s) => startMission(s, id, 'mediation'), { sound: 'place' })}>Unterhändler senden</ActionButton>
        </div>
      )}
    </Leaf>
  );
}
