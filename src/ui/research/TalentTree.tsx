import { useMemo, useState } from 'react';
import { TALENT_BRANCH_NAMES, TALENT_BRANCH_TEXTS, TALENT_MAP } from '../../game/data/talents';
import { learnTalent, respecCost, talentBlocker, xpForNext } from '../../game/systems/progression';
import type { GameState, TalentBranch } from '../../game/types';
import { act } from '../../store';
import { long, short } from '../../utils/format';
import { EffectList } from '../effects';
import { ActionButton, Button, Icon, ProgressBar } from '../kit';
import { askRespec } from './actions';
import { EffectSteps } from './EffectSteps';
import { TALENT_ICON } from './icons';
import { layoutTree, talentItems, talentPointsIn, talentsIn } from './model';
import { Plate, Tree, TreeButton, type PlateLook } from './Tree';
import css from './research.module.css';

const BRANCHES = Object.keys(TALENT_BRANCH_NAMES) as TalentBranch[];

export function TalentTree({ state }: { state: GameState }) {
  const [branch, setBranch] = useState<TalentBranch>(() => [...BRANCHES].sort((a, b) => talentPointsIn(state, b) - talentPointsIn(state, a))[0] ?? 'diligence');
  const [picked, setPicked] = useState<string | null>(null);
  const layout = useMemo(() => layoutTree(talentItems(branch), new Set(), false), [branch]);
  const list = talentsIn(branch);
  const selected = TALENT_MAP[picked ?? ''] ?? list.find((t) => talentBlocker(state, t.id) === null) ?? list[0];
  const spent = Object.values(state.talents).reduce((sum, rank) => sum + rank, 0);
  const cost = respecCost(state);
  const points = state.talentPoints;

  if (!selected) return null;
  const rank = state.talents[selected.id] ?? 0;
  const maxed = rank >= selected.maxRank;
  return (
    <>
      <section className={css.desk} aria-label="Talentpunkte">
        <div className={css.points}>
          <span className={css.pointCount} data-some={points > 0}>{points}</span>
          <div className={css.jobText}>
            <strong>{points === 1 ? 'Talentpunkt frei' : 'Talentpunkte frei'}</strong>
            <ProgressBar value={state.xp / xpForNext(state.level)} tone="gold" label={`${short(state.xp)} / ${short(xpForNext(state.level))} bis Level ${state.level + 1}`} />
          </div>
        </div>
      </section>
      <div className={css.cloth} data-branch={branch}>
        <div className={css.pennants} role="tablist" aria-label="Talentpfade">
          {BRANCHES.map((b) => (
            <button key={b} type="button" role="tab" aria-selected={b === branch} data-branch={b} className={css.pennant} data-wide onClick={() => { setBranch(b); setPicked(null); }}>
              <Icon name={`talent:${b}`} size={b === branch ? 36 : 28} />
              <span>{TALENT_BRANCH_NAMES[b]} {talentPointsIn(state, b)}</span>
            </button>
          ))}
        </div>
        <Tree label={`Talente: ${TALENT_BRANCH_NAMES[branch]}`} layout={layout} tone={(e) => (state.talents[e.from] ? 'on' : 'open')}
          renderNode={(id) => {
            const def = TALENT_MAP[id];
            if (!def) return null;
            const own = state.talents[id] ?? 0;
            const locked = !!def.requires && !state.talents[def.requires];
            const look: PlateLook = own >= def.maxRank ? 'done' : locked ? 'locked' : points > 0 ? 'ready' : own > 0 ? 'queued' : 'poor';
            return (
              <TreeButton name={def.name} look={look} selected={id === selected.id} label={`${def.name}: Rang ${own} von ${def.maxRank}${locked ? ', gesperrt' : ''}`} onClick={() => setPicked(id)}>
                <Plate icon={TALENT_ICON[id] ?? `talent:${branch}`} look={look} badge={locked ? { icon: 'ui:lock', tone: 'dark' } : { text: `${own}/${def.maxRank}`, tone: own >= def.maxRank ? 'good' : own > 0 ? 'blue' : 'dark' }} />
              </TreeButton>
            );
          }}
        />
        <p className={css.branchText}>{TALENT_BRANCH_TEXTS[branch]}</p>
        {spent > 0 && (
          <div className={css.respec}>
            <Button block variant="wood" icon="ui:rotate" disabled={state.resources.gold < cost} onClick={() => void askRespec()}
              sub={state.resources.gold < cost ? `Kostet ${long(cost)} Gold, du hast ${long(state.resources.gold)}` : `Kostet ${long(cost)} Gold`}>
              {spent === 1 ? 'Talentpunkt neu verteilen' : `Alle ${spent} Punkte neu verteilen`}
            </Button>
          </div>
        )}
      </div>
      <section className={css.detail} aria-live="polite" aria-label={selected.name}>
        <h3><Icon name={TALENT_ICON[selected.id] ?? `talent:${branch}`} size={36} /><span>{selected.name}<small>Rang {rank} von {selected.maxRank}</small></span></h3>
        <p>{selected.description}</p>
        <div className={css.ranks}>
          {maxed ? <EffectList effects={selected.effectsPerRank} scale={rank} /> : <EffectSteps effects={selected.effectsPerRank} rank={rank} />}
        </div>
        {maxed
          ? <Button block disabled icon="ui:check">Höchster Rang erreicht</Button>
          : <ActionButton blocker={talentBlocker(state, selected.id)} variant="primary" icon="ui:star" onClick={() => { setPicked(selected.id); act((s) => learnTalent(s, selected.id), { sound: 'research' }); }}>Lernen für 1 Punkt</ActionButton>}
      </section>
    </>
  );
}
