import { AGES } from '../../game/data/ages';
import { RESOURCE_MAP } from '../../game/data/resources';
import { TECH_BRANCH_NAMES, TECH_MAP } from '../../game/data/techs';
import { requirementText, unmetRequirements } from '../../game/engine/metrics';
import { researchBlocker, startResearch, techCost, techDuration } from '../../game/systems/research';
import type { GameState, TechDef } from '../../game/types';
import { act, openSheet, useGame } from '../../store';
import { duration, short } from '../../utils/format';
import { EffectList } from '../effects';
import { ActionButton, Button, CostList, Icon, ProgressBar, Section, Sheet } from '../kit';
import { askCancelResearch } from '../research/actions';
import { followersOf, hasLibrary, queueTimes, shortages, techStatus, unlocksOf } from '../research/model';
import { statusText, TechPlate } from '../research/ResearchTree';
import css from '../research/sheets.module.css';
import type { SheetProps } from '../shell/SheetHost';

export function TechSheet({ tech, onClose }: SheetProps<'tech'>) {
  const state = useGame();
  const def = TECH_MAP[tech];
  if (!def) return <Sheet title="Unbekannte Forschung" onClose={onClose}><p>Diese Forschung gibt es nicht.</p></Sheet>;

  const status = techStatus(state, def);
  const cost = techCost(state, def.id);
  const time = techDuration(state, def.id);
  const queue = queueTimes(state);
  const entry = queue.find((q) => q.def.id === def.id);
  const busy = queue[queue.length - 1]?.until ?? 0;
  const lacking = entry || status.kind === 'done' ? [] : shortages(state, cost);
  const unlocks = unlocksOf(def.id);
  const followers = followersOf(def.id);
  const needsAge = state.age < def.age;
  const needsLibrary = !hasLibrary(state);
  const other = unmetRequirements(state, def.requires);
  const blocker = researchBlocker(state, def.id);

  const footer = entry
    ? <Button block variant="danger" icon="ui:close" onClick={() => void askCancelResearch(def.id)}>{status.kind === 'active' ? 'Forschung abbrechen' : 'Aus der Reihe nehmen'}</Button>
    : status.kind === 'done' ? undefined
      : (
        <ActionButton blocker={blocker} variant="primary" icon={queue.length > 0 ? 'ui:queue' : 'nav:research'} onClick={() => { if (act((s) => startResearch(s, def.id), { sound: 'research' }).ok) onClose(); }}
          {...(blocker === null && queue.length > 0 ? { sub: `beginnt in ${duration(busy)}` } : {})}>
          {queue.length > 0 ? 'Einreihen' : 'Erforschen'}
        </ActionButton>
      );

  return (
    <Sheet title={def.name} sub={`${TECH_BRANCH_NAMES[def.branch]} · ${AGES[def.age]?.name}`} lead={<span className={css.lead}><TechPlate def={def} status={status} size={36} /></span>} onClose={onClose} {...(footer ? { footer } : {})}>
      <p className={css.lore}>{def.description}</p>

      {entry && (
        <div className={css.running}>
          <ProgressBar value={entry.progress} tone="blue" smooth label={status.kind === 'active' ? `noch ${duration(entry.left)}` : `beginnt in ${duration(entry.until - entry.left)}`} />
        </div>
      )}
      {status.kind === 'done' && <p className={css.doneNote}><Icon name="ui:check" size={24} />Erforscht. Die Wirkung gilt im ganzen Reich.</p>}

      <Section title="Wirkung" icon="ui:sparkle">
        <EffectList effects={def.effects} />
      </Section>

      {unlocks.length > 0 && (
        <Section title="Schaltet frei" icon="ui:gift">
          <ul className={css.unlocks}>
            {unlocks.map((u) => <li key={u.kind + u.name}><Icon name={u.icon} size={u.icon.startsWith('building:') ? 60 : 48} /><span><strong>{u.name}</strong>{u.kind}</span></li>)}
          </ul>
        </Section>
      )}

      {!entry && status.kind !== 'done' && (
        <Section title="Kosten" icon="ui:coins" aside={<span className={css.time}><Icon name="ui:time" size={20} />{duration(time)}</span>}>
          <CostList cost={cost} have={state.resources} />
          {lacking.length > 0 && (
            <ul className={css.links}>
              {lacking.map((s) => (
                <li key={s.res}>
                  <button type="button" onClick={() => openSheet('resource', { res: s.res })}>
                    <Icon name={`res:${s.res}`} size={24} />
                    <span>{short(Math.ceil(s.amount))} {RESOURCE_MAP[s.res].name} fehlen
                      <small>{s.tooSmall ? 'Dein Lager ist dafür zu klein' : s.eta !== null ? `genug in etwa ${s.eta < 3600 ? `${Math.ceil(s.eta / 60)} min` : duration(s.eta)}` : 'Zurzeit kommt nichts hinzu'}</small></span>
                    <Icon name="ui:arrow-right" size={20} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {(def.prereqs.length > 0 || (status.kind !== 'done' && (needsAge || needsLibrary || other.length > 0))) && (
        <Section title="Voraussetzungen" icon="ui:lock">
          <ul className={css.links}>
            {status.kind !== 'done' && needsAge && (
              <li><button type="button" onClick={() => openSheet('age', {})}><Icon name="ui:crown" size={24} /><span>{AGES[def.age]?.name}<small data-bad>Zeitalter noch nicht erreicht</small></span><Icon name="ui:arrow-right" size={20} /></button></li>
            )}
            {status.kind !== 'done' && needsLibrary && <li><div><Icon name="building:library" size={24} /><span>Bibliothek<small data-bad>noch nicht gebaut</small></span></div></li>}
            {def.prereqs.map((id) => <TechLink key={id} state={state} id={id} home={def} />)}
            {status.kind !== 'done' && other.map((r) => <li key={r.metric}><div><Icon name="ui:lock" size={24} /><span>{requirementText(r)}</span></div></li>)}
          </ul>
        </Section>
      )}

      {followers.length > 0 && (
        <Section title="Führt weiter zu" icon="ui:arrow-right">
          <ul className={css.links}>{followers.map((t) => <TechLink key={t.id} state={state} id={t.id} home={def} />)}</ul>
        </Section>
      )}
    </Sheet>
  );
}

/** Verweis auf eine andere Technologie; nennt den Zweig, wenn er ein anderer ist. */
function TechLink({ state, id, home }: { state: GameState; id: string; home: TechDef }) {
  const def = TECH_MAP[id];
  if (!def) return null;
  const status = techStatus(state, def);
  return (
    <li>
      <button type="button" className={css.techLink} onClick={() => openSheet('tech', { tech: id })}>
        <TechPlate def={def} status={status} size={24} />
        <span>{def.name}<small>{def.branch !== home.branch && `${TECH_BRANCH_NAMES[def.branch]} · `}{statusText(status)}</small></span>
        <Icon name="ui:arrow-right" size={20} />
      </button>
    </li>
  );
}
