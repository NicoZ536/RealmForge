import { Fragment, useState } from 'react';
import { achievementStatus, claimAchievement, type AchievementStatus } from '../../game/systems/quests';
import type { GameState } from '../../game/types';
import { act } from '../../store';
import { short } from '../../utils/format';
import { effectText } from '../effects';
import { Button, Icon, ProgressBar, Section } from '../kit';
import type { CelebrateOptions } from './Celebration';
import { Medal } from './Medal';
import { ACHIEVEMENT_GROUPS, achievementIcon, achievementText, ROMAN, TIER_TOTAL, UNGROUPED } from './logic';
import s from './trophies.module.css';

type Celebrate = (from: DOMRect, options: CelebrateOptions) => void;
const GROUPS = UNGROUPED.length > 0 ? [...ACHIEVEMENT_GROUPS, { id: 'other', name: 'Weitere Taten', icon: 'ui:trophy', members: UNGROUPED }] : ACHIEVEMENT_GROUPS;

/** Reiter „Erfolge“: Medaillen auf Regalen; Antippen klappt Einzelheiten auf. */
export function TrophyHall({ state, celebrate }: { state: GameState; celebrate: Celebrate }) {
  const [open, setOpen] = useState<string | null>(null);
  const all = achievementStatus(state);
  const byId = new Map(all.map((a) => [a.def.id, a]));
  const ready = all.filter((a) => a.claimable);
  const claimed = all.reduce((sum, a) => sum + a.claimed, 0);

  const claim = (from: Element, status: AchievementStatus) => {
    const rect = from.getBoundingClientRect();
    const result = act((st) => claimAchievement(st, status.def.id), { sound: 'quest' });
    if (!result.ok) return;
    celebrate(rect, {
      stamp: `Stufe ${ROMAN[result.value.tier - 1] ?? result.value.tier}`, bursts: ['confetti', 'magic'],
      gains: status.def.effectsPerTier.map((e) => ({ icon: 'ui:star', text: effectText(e) })),
    });
  };

  return (
    <>
      <div className={s.summary}>
        <Icon name="ui:trophy" size={48} />
        <div>
          <b>{claimed} von {TIER_TOTAL} Medaillenstufen</b>
          <ProgressBar thin value={claimed / TIER_TOTAL} tone="gold" />
          <span>Jede Stufe stärkt dein Reich für immer, auch in künftigen Dynastien.</span>
        </div>
      </div>
      {ready.length > 0 && (
        <>
          <Section title="Bereit zur Verleihung" icon="ui:star" />
          <ul>
            {ready.map((a) => (
              <li key={a.def.id} className={s.ready}>
                <Medal rank={a.claimed + 1} icon={achievementIcon(a.def)} />
                <div>
                  <b>{a.def.name}</b>
                  <span>{achievementText(a.text)}</span>
                  <span className="k-good">{a.def.effectsPerTier.map((e) => effectText(e)).join(', ')}</span>
                </div>
                <Button variant="gold" small onClick={(e) => claim(e.currentTarget, a)}>Verleihen</Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {GROUPS.map((group) => (
        <Section key={group.id} title={group.name} icon={group.icon}>
          <ul className={s.shelf}>
            {group.members.map((id) => {
              const a = byId.get(id);
              if (!a) return null;
              const expanded = open === id;
              return (
                <Fragment key={id}>
                  <li>
                    <button type="button" className={s.trophy} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : id)}>
                      <Medal rank={a.claimed} icon={achievementIcon(a.def)} dim={a.claimed === 0} />
                      <span className={s.pips} role="img" aria-label={`${a.claimed} von ${a.def.tiers.length} Stufen`}>
                        {a.def.tiers.map((tier, i) => <i key={tier} data-on={i < a.claimed} data-ready={i >= a.claimed && i < a.reached} />)}
                      </span>
                      <span className={s.name}>{a.def.name}</span>
                    </button>
                  </li>
                  {expanded && <li className={s.detail}><TrophyDetail status={a} /></li>}
                </Fragment>
              );
            })}
          </ul>
        </Section>
      ))}
    </>
  );
}

function TrophyDetail({ status: a }: { status: AchievementStatus }) {
  return (
    <div>
      <p className={s.task}>{achievementText(a.text)}</p>
      <ProgressBar value={a.value / a.target} tone={a.complete || a.claimable ? 'green' : 'gold'} label={a.complete ? 'Vollendet' : `${short(a.value)} / ${short(a.target)}`} />
      <dl>
        <dt>Je Stufe</dt><dd>{a.def.effectsPerTier.map((e) => effectText(e)).join(', ')}</dd>
        <dt>Bisher</dt><dd className={a.claimed > 0 ? 'k-good' : undefined}>{a.claimed > 0 ? a.def.effectsPerTier.map((e) => effectText(e, a.claimed)).join(', ') : 'noch keine Stufe verliehen'}</dd>
        <dt>Stufen</dt><dd>{a.def.tiers.map((t) => short(t)).join(' · ')}</dd>
      </dl>
    </div>
  );
}
