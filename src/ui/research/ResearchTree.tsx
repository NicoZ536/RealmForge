import { useMemo, useState } from 'react';
import { AGES } from '../../game/data/ages';
import { RESOURCE_MAP } from '../../game/data/resources';
import { TECH_BRANCH_NAMES, TECH_BRANCHES, TECH_MAP } from '../../game/data/techs';
import { queueLimit } from '../../game/systems/research';
import type { AgeIndex, GameState, TechBranch, TechDef } from '../../game/types';
import { openSheet } from '../../store';
import { duration } from '../../utils/format';
import { Icon } from '../kit';
import { TECH_ICON } from './icons';
import { branchTechs, finishedAges, FOLDED, isKnown, layoutTree, techItems, techStatus, type TechStatus } from './model';
import { Plate, Tree, TreeButton, type PlateBadge } from './Tree';
import css from './research.module.css';

const LOCK_TEXT = { age: 'Zeitalter noch nicht erreicht', prereq: 'Voraussetzung fehlt', library: 'Bibliothek fehlt' } as const;

export function statusText(status: TechStatus): string {
  switch (status.kind) {
    case 'done': return 'Erforscht';
    case 'active': return `Wird erforscht, noch ${duration(status.left)}`;
    case 'queued': return `Wartet auf Platz ${status.place + 1}`;
    case 'ready': return 'Kann erforscht werden';
    case 'poor': return `Es fehlt ${RESOURCE_MAP[status.missing].name}`;
    case 'locked': return LOCK_TEXT[status.by];
  }
}

export function statusBadge(status: TechStatus): PlateBadge {
  switch (status.kind) {
    case 'done': return { icon: 'ui:check', tone: 'dark' };
    case 'active': return { icon: 'ui:time', tone: 'blue' };
    case 'queued': return { text: String(status.place + 1), tone: 'blue' };
    case 'ready': return { icon: 'ui:up', tone: 'gold' };
    case 'poor': return { icon: `res:${status.missing}`, tone: 'bad' };
    case 'locked': return { icon: 'ui:lock', tone: 'dark' };
  }
}

export function TechPlate({ def, status, size }: { def: TechDef; status: TechStatus; size?: number }) {
  return <Plate icon={TECH_ICON[def.id] ?? `tech:${def.branch}`} look={status.kind} badge={statusBadge(status)} progress={status.kind === 'active' ? status.progress : undefined} {...(size ? { size } : {})} />;
}

let remembered: TechBranch | null = null;
/** Zuletzt betrachteter Zweig, sonst der laufende, sonst der erste mit einer möglichen Forschung. */
function firstBranch(state: GameState): TechBranch {
  if (remembered) return remembered;
  const active = TECH_MAP[state.research.queue[0]?.tech ?? ''];
  return active?.branch ?? TECH_BRANCHES.find((b) => branchTechs(b).some((t) => techStatus(state, t).kind === 'ready')) ?? 'agriculture';
}

export function ResearchTree({ state }: { state: GameState }) {
  const [branch, setBranch] = useState(() => firstBranch(state));
  const [unfolded, setUnfolded] = useState(false);
  const finished = finishedAges(state, branch);
  const foldTo = unfolded ? 0 : (finished[finished.length - 1] ?? 0);
  const layout = useMemo(() => layoutTree(techItems(branch, foldTo), new Set([FOLDED]), true), [branch, foldTo]);

  const techs = branchTechs(branch);
  const status = new Map(techs.map((t) => [t.id, techStatus(state, t)]));
  const doneCount = techs.filter((t) => status.get(t.id)?.kind === 'done').length;
  const free = state.research.queue.length < queueLimit(state);

  const choose = (next: TechBranch) => {
    remembered = next;
    setBranch(next);
    setUnfolded(false);
  };

  const beam = (section: number) => {
    if (section === FOLDED) {
      const names = finished.map((a) => AGES[a]?.name);
      return (
        <button type="button" className={css.beam} data-done aria-expanded={false} onClick={() => setUnfolded(true)}>
          <Icon name="ui:check" size={20} /><span>{names.length === 1 ? names[0] : `${names[0]} bis ${names[names.length - 1]}`}</span><small>erforscht</small><Icon name="ui:plus" size={16} />
        </button>
      );
    }
    const age = AGES[section];
    const own = techs.filter((t) => t.age === section);
    const done = own.filter((t) => status.get(t.id)?.kind === 'done').length;
    if (finished.includes(section as AgeIndex)) {
      return (
        <button type="button" className={css.beam} data-done aria-expanded onClick={() => setUnfolded(false)}>
          <Icon name="ui:check" size={20} /><span>{age?.name}</span><small>zuklappen</small><Icon name="ui:minus" size={16} />
        </button>
      );
    }
    if (section > state.age) {
      return (
        <button type="button" className={css.beam} data-locked aria-label={`${age?.name}: noch nicht erreicht. Zeitalter ansehen`} onClick={() => openSheet('age', {})}>
          <Icon name="ui:lock" size={20} /><span>{age?.name}</span><small>{section === state.age + 1 ? 'nächstes Zeitalter' : 'fernes Zeitalter'}</small><Icon name="ui:arrow-right" size={16} />
        </button>
      );
    }
    return <div className={css.beam}><span>{age?.name}</span><small>{done} von {own.length}</small></div>;
  };

  return (
    <div className={css.cloth} data-branch={branch}>
      <div className={css.pennants} role="tablist" aria-label="Forschungszweige">
        {TECH_BRANCHES.map((b) => {
          const list = branchTechs(b);
          const done = list.filter((t) => state.research.done.includes(t.id)).length;
          const ready = free && list.some((t) => techStatus(state, t).kind === 'ready');
          return (
            <button key={b} type="button" role="tab" aria-selected={b === branch} data-branch={b} className={css.pennant} onClick={() => choose(b)}
              aria-label={`${TECH_BRANCH_NAMES[b]}: ${done} von ${list.length} erforscht${ready ? ', neue Forschung möglich' : ''}`}>
              <Icon name={`tech:${b}`} size={b === branch ? 36 : 28} />
              <span>{done}/{list.length}</span>
              {ready && <Icon name="ui:up" size={16} className={css.spark ?? ''} />}
            </button>
          );
        })}
      </div>
      <h2 className={css.branchTitle}>{TECH_BRANCH_NAMES[branch]}<small>{doneCount === techs.length ? 'Zweig vollendet' : `${doneCount} von ${techs.length} erforscht`}</small></h2>
      <Tree label={`Forschungsbaum ${TECH_BRANCH_NAMES[branch]}`} layout={layout} renderBeam={beam}
        tone={(e) => (status.get(e.from)?.kind === 'done' ? 'on' : isKnown(state, e.from) ? 'busy' : 'open')}
        renderNode={(id) => {
          const def = TECH_MAP[id], s = status.get(id);
          if (!def || !s) return null;
          const foreign = def.prereqs.flatMap((p) => { const t = TECH_MAP[p]; return t && t.branch !== branch ? [t] : []; });
          return (
            <TreeButton name={def.name} look={s.kind} label={`${def.name}: ${statusText(s)}`} onClick={() => openSheet('tech', { tech: id })}>
              <span className={css.plateRow}>
                {foreign.map((t) => (
                  <span key={t.id} className={css.foreign} data-met={isKnown(state, t.id)} title={`Benötigt „${t.name}“ aus ${TECH_BRANCH_NAMES[t.branch]}`}><Icon name={`tech:${t.branch}`} size={16} /></span>
                ))}
                <TechPlate def={def} status={s} />
              </span>
            </TreeButton>
          );
        }}
      />
      <ul className={css.legend} aria-label="Zeichenerklärung">
        {LEGEND.map(([badge, text]) => <li key={text}><span className={css.badge} data-tone={badge.tone}>{badge.icon ? <Icon name={badge.icon} size={16} /> : badge.text}</span>{text}</li>)}
        <li><span className={css.foreign} data-met><Icon name="tech:science" size={16} /></span>baut auf anderem Zweig auf</li>
      </ul>
    </div>
  );
}

const LEGEND: readonly [PlateBadge, string][] = [
  [{ icon: 'ui:up', tone: 'gold' }, 'jetzt möglich'], [{ icon: 'res:gold', tone: 'bad' }, 'diese Ware fehlt'], [{ text: '2', tone: 'blue' }, 'wartet in der Reihe'],
  [{ icon: 'ui:check', tone: 'dark' }, 'erforscht'], [{ icon: 'ui:lock', tone: 'dark' }, 'noch gesperrt'],
];
