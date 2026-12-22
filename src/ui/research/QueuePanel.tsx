import { useState } from 'react';
import { BUILDING_MAP } from '../../game/data/buildings';
import { TECHS } from '../../game/data/techs';
import { buildBlocker } from '../../game/systems/buildings';
import { derived, mod } from '../../game/engine/derived';
import { queueLimit } from '../../game/systems/research';
import type { GameState } from '../../game/types';
import { beginBuild, openSheet } from '../../store';
import { duration, percent, signedPercent } from '../../utils/format';
import { ActionButton, Button, Icon, IconButton, ProgressBar } from '../kit';
import { askCancelResearch } from './actions';
import { TECH_ICON } from './icons';
import { hasLibrary, queueTimes, speedSources, techStatus } from './model';
import { Plate } from './Tree';
import css from './research.module.css';

const decimal = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });

/** Schreibpult der Gelehrten: laufende Forschung, wartende Aufträge, Tempo. */
export function QueuePanel({ state }: { state: GameState }) {
  const [showSpeed, setShowSpeed] = useState(false);
  if (!hasLibrary(state) && state.research.queue.length === 0) return <NoLibrary state={state} />;

  const [active, ...waiting] = queueTimes(state);
  const limit = queueLimit(state);
  const free = limit - state.research.queue.length;
  return (
    <section className={css.desk} aria-label="Forschungsreihe">
      {active ? (
        <div className={css.job}>
          <button type="button" className={css.jobMain} onClick={() => openSheet('tech', { tech: active.def.id })} aria-label={`${active.def.name} ansehen, noch ${duration(active.left)}`}>
            <Plate icon={TECH_ICON[active.def.id] ?? 'nav:research'} look="active" size={36} />
            <span className={css.jobText}>
              <strong>{active.def.name}</strong>
              <ProgressBar value={active.progress} tone="blue" smooth label={`noch ${duration(active.left)}`} />
            </span>
          </button>
          <IconButton icon="ui:close" label={`${active.def.name} abbrechen`} onClick={() => void askCancelResearch(active.def.id)} />
        </div>
      ) : (
        <div className={css.idle}><Icon name="prof:scholar" size={48} /><p><strong>Die Gelehrten haben Muße</strong>{idleHint(state)}</p></div>
      )}
      {waiting.map((w, i) => (
        <div key={w.def.id} className={css.waiting}>
          <button type="button" className={css.jobMain} onClick={() => openSheet('tech', { tech: w.def.id })}>
            <span className={css.place}>{i + 2}</span>
            <Icon name={TECH_ICON[w.def.id] ?? 'nav:research'} size={24} />
            <span className={css.jobText}>{w.def.name}</span>
            <span className={css.until}>in {duration(w.until)}</span>
          </button>
          <IconButton icon="ui:close" label={`${w.def.name} aus der Reihe nehmen`} onClick={() => void askCancelResearch(w.def.id)} />
        </div>
      ))}
      <div className={css.deskFoot}>
        <span>{free > 0 ? `${free} ${free === 1 ? 'Platz' : 'Plätze'} frei` : `Alle ${limit} Plätze belegt`}</span>
        <button type="button" className={css.speed} aria-expanded={showSpeed} onClick={() => setShowSpeed(!showSpeed)}>
          <Icon name="ui:time" size={20} />Tempo ×{decimal(derived(state).researchSpeed)}<Icon name={showSpeed ? 'ui:minus' : 'ui:plus'} size={16} />
        </button>
      </div>
      {showSpeed && <SpeedDetails state={state} />}
    </section>
  );
}

function idleHint(state: GameState): string {
  const open = TECHS.map((t) => techStatus(state, t)).filter((s) => s.kind !== 'done');
  const ready = open.filter((s) => s.kind === 'ready').length;
  if (ready > 0) return ready === 1 ? 'Eine Forschung ist möglich. Du erkennst sie am goldenen Rand.' : `${ready} Forschungen sind möglich. Du erkennst sie am goldenen Rand.`;
  if (open.some((s) => s.kind === 'poor')) return 'Für die nächsten Forschungen fehlen dir noch Waren.';
  return open.length > 0 ? 'In diesem Zeitalter ist alles erforscht. Neue Fragen bringt erst das nächste.' : 'Alles, was es zu wissen gibt, ist erforscht.';
}

function SpeedDetails({ state }: { state: GameState }) {
  const bonus = mod(state, 'research.speed');
  const cost = mod(state, 'research.cost');
  return (
    <ul className={css.sources}>
      <li><Icon name="prof:scholar" size={24} /><span>Grundtempo</span><b>1</b></li>
      {speedSources(state).map((s) => (
        <li key={s.building.uid}>
          <button type="button" onClick={() => openSheet('building', { uid: s.building.uid })}>
            <Icon name={`building:${s.building.type}`} size={24} />
            <span>{s.name} Stufe {s.building.level}<small data-low={s.staffed < 1}>{s.staffed < 1 ? `nur zu ${percent(s.staffed)} besetzt` : 'voll besetzt'}</small></span>
            <b>+{decimal(s.value)}</b>
          </button>
        </li>
      ))}
      <li><Icon name="ui:sparkle" size={24} /><span>Boni aus Forschung, Talenten und Erbe</span><b>{signedPercent(bonus)}</b></li>
      {cost !== 0 && <li><Icon name="ui:coins" size={24} /><span>Forschungskosten</span><b>{signedPercent(Math.max(-0.7, cost))}</b></li>}
    </ul>
  );
}

function NoLibrary({ state }: { state: GameState }) {
  const building = state.buildings.some((b) => b.type === 'library');
  const tooEarly = state.age < BUILDING_MAP.library.age;
  return (
    <section className={css.desk} aria-label="Forschungsreihe">
      <div className={css.idle}>
        <Icon name="building:library" size={72} />
        <p><strong>{building ? 'Die Bibliothek entsteht' : 'Ohne Bibliothek keine Forschung'}</strong>
          {building ? 'Sobald sie fertig ist, beginnen die Gelehrten mit der Arbeit.' : tooEarly ? 'Im Dorfzeitalter kannst du sie errichten. Sieh dir schon an, was dich erwartet.' : 'Baue eine Bibliothek, dann forschen die Gelehrten für dich.'}</p>
      </div>
      {!building && (tooEarly
        ? <Button block variant="gold" icon="ui:crown" onClick={() => openSheet('age', {})}>Weg ins Dorfzeitalter</Button>
        : <ActionButton blocker={buildBlocker(state, 'library')} variant="primary" icon="ui:hammer" onClick={() => beginBuild('library')}>Bibliothek bauen</ActionButton>)}
    </section>
  );
}
