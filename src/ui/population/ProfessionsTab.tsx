import { useState } from 'react';
import { PRODUCTION } from '../../game/data/balance';
import { BUILDING_MAP } from '../../game/data/buildings';
import { PROFESSIONS, PROFESSION_MAP } from '../../game/data/professions';
import { requirementText, unmetRequirements } from '../../game/engine/metrics';
import { countType, isUnlocked } from '../../game/systems/buildings';
import { trainProfession, trainingCost, workersByProfession } from '../../game/systems/population';
import type { GameState, ProfessionId } from '../../game/types';
import { act, openSheet, setTab, toast } from '../../store';
import { rate, signedPercent } from '../../utils/format';
import { ActionButton, Button, CostList, Icon } from '../kit';
import { Figure } from './Figure';
import { points } from './LeverList';
import { EMPLOYERS, ageName, professionBonus, trainingBlocker, trainingPreview, wagePerWorker } from './insight';
import s from './population.module.css';

/** Trennstellen für schmale Anzeigen; auf breiteren steht der Name in einer Zeile. */
const BREAKS: Partial<Record<ProfessionId, string>> = { miner: 'Berg\u00ADarbeiter', craftsman: 'Hand\u00ADwerker' };

/** Halle der Zünfte: zehn Berufe auf Regalböden, darunter die Urkunde des gewählten. */
export function ProfessionsTab({ state }: { state: GameState }) {
  const [chosen, setChosen] = useState<ProfessionId>('woodcutter');
  const staff = workersByProfession(state);
  return (
    <>
      <div className={s.hall} role="radiogroup" aria-label="Berufe">
        {PROFESSIONS.map((p) => {
          const locked = state.age < p.age;
          const level = state.population.training[p.id];
          return (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === chosen} className={s.niche} data-locked={locked} onClick={() => setChosen(p.id)}
              aria-label={locked ? `${p.plural}, gesperrt bis ${ageName(p.age)}` : `${p.plural}: ${staff[p.id].assigned} von ${staff[p.id].slots} Stellen, Ausbildung ${level}`}>
              <Figure kind={p.id} scale={2} ghost={locked} />
              <span className={s.nicheName}>{BREAKS[p.id] ?? p.plural}</span>
              {locked ? <Icon name="ui:lock" size={16} /> : <span className={s.nicheCount}>{staff[p.id].assigned}{level > 0 && <i>{level}</i>}</span>}
            </button>
          );
        })}
      </div>
      <Charter key={chosen} state={state} id={chosen} assigned={staff[chosen].assigned} slots={staff[chosen].slots} />
    </>
  );
}

function Charter({ state, id, assigned, slots }: { state: GameState; id: ProfessionId; assigned: number; slots: number }) {
  const def = PROFESSION_MAP[id];
  const locked = state.age < def.age;
  const level = state.population.training[id];
  const bonus = professionBonus(state, id);
  const wage = wagePerWorker(state, id);
  return (
    <article className={s.charter}>
      <header className={s.charterHead}>
        <Figure kind={id} scale={3} ghost={locked} />
        <div>
          <h2>{def.name}</h2>
          <p>{def.description}</p>
        </div>
      </header>
      {locked
        ? <p className={s.lockNote}><Icon name="ui:lock" size={24} /><span>Dieser Beruf entsteht im Zeitalter <b>{ageName(def.age)}</b>.</span></p>
        : (
          <dl className={s.facts}>
            <div><dt>Im Dienst</dt><dd>{assigned} von {slots}</dd></div>
            <div><dt>Arbeitstempo</dt><dd>{bonus === null ? 'fest' : bonus === 0 ? 'normal' : signedPercent(bonus)}</dd></div>
            <div><dt>Lohn je Kopf</dt><dd>{wage > 0 ? <>{wage.toLocaleString('de-DE', { maximumFractionDigits: 2 })}<Icon name="res:gold" size={20} title="Gold" />/min</> : 'noch keiner'}</dd></div>
          </dl>
        )}
      {!locked && <Training state={state} id={id} level={level} />}
      <Employers state={state} id={id} locked={locked} open={slots > assigned} />
    </article>
  );
}

function Training({ state, id, level }: { state: GameState; id: ProfessionId; level: number }) {
  const train = () => {
    if (act((st) => trainProfession(st, id), { sound: 'upgrade' }).ok) toast(`${PROFESSION_MAP[id].plural}: Ausbildung Stufe ${level + 1}`, { tone: 'good', icon: `prof:${id}` });
  };
  const next = level < PRODUCTION.maxTraining ? trainingPreview(state, id) : null;
  return (
    <>
      <h3 className={s.sub}>Ausbildung<small>{level === PRODUCTION.maxTraining ? 'Meisterstufe' : `Stufe ${level} von ${PRODUCTION.maxTraining}`}</small></h3>
      <div className={s.pips} role="img" aria-label={`Ausbildungsstufe ${level} von ${PRODUCTION.maxTraining}`}>
        {Array.from({ length: PRODUCTION.maxTraining }, (_, i) => <i key={i} data-on={i < level} data-next={i === level} />)}
      </div>
      {next ? (
        <>
          <ul className={s.gains}>
            {next.speed > 0 && <li><Icon name="ui:hammer" size={24} /><b className="k-good">{signedPercent(next.speed)}</b> Arbeitstempo</li>}
            {next.mood > 0 && <li><Icon name="happy:work" size={24} /><b className="k-good">{next.mood < 0.1 ? 'ein wenig' : points(next.mood)}</b> Zufriedenheit</li>}
            {next.wages > 0.005 && <li><Icon name="res:gold" size={24} /><b className="k-bad">{next.wages < 0.05 ? 'etwas mehr' : `${rate(next.wages)}/min`}</b> Lohn</li>}
          </ul>
          <div className={s.feastCost}><span className="k-muted">Kosten</span><CostList cost={trainingCost(state, id)} have={state.resources} /></div>
          <ActionButton variant="primary" icon="ui:upgrade" blocker={trainingBlocker(state, id)} onClick={train}>Auf Stufe {level + 1} ausbilden</ActionButton>
        </>
      ) : <p className={s.note}>Besser geht es nicht: Diese Zunft hat ausgelernt.</p>}
    </>
  );
}

function Employers({ state, id, locked, open }: { state: GameState; id: ProfessionId; locked: boolean; open: boolean }) {
  // Regionale Betriebe erscheinen erst, wenn es sie gibt: Sonst würde die Liste Unentdecktes verraten.
  const types = EMPLOYERS[id].filter((type) => !BUILDING_MAP[type].region || countType(state, type) > 0);
  return (
    <>
      <h3 className={s.sub}>Arbeitsplätze</h3>
      <ul className={s.employers}>
        {types.map((type) => {
          const def = BUILDING_MAP[type];
          const count = countType(state, type);
          const available = isUnlocked(state, type);
          const unmet = unmetRequirements(state, def.requires)[0];
          const note = count > 0 ? `${count}× im Reich` : available ? 'Noch nicht gebaut' : state.age < def.age ? ageName(def.age) : unmet ? requirementText(unmet) : '';
          return <li key={type} data-off={count === 0}><Icon name={`building:${type}`} size={48} /><b>{def.name}</b><span>{!available && count === 0 && <Icon name="ui:lock" size={16} />}{note}</span></li>;
        })}
      </ul>
      {!locked && (
        <div className={s.groupActions}>
          {open && <Button small variant="primary" icon="ui:population" onClick={() => setTab('population', 'workers')}>Stellen besetzen</Button>}
          <Button small icon="ui:hammer" onClick={() => openSheet('build', { category: BUILDING_MAP[types.find((t) => isUnlocked(state, t)) ?? types[0]!].category })}>Betrieb bauen</Button>
        </div>
      )}
    </>
  );
}
