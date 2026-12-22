import { useEffect, useRef, useState } from 'react';
import { MAP } from '../../game/data/balance';
import { RECIPE_MAP } from '../../game/data/recipes';
import { PROFESSION_MAP } from '../../game/data/professions';
import { buildDuration } from '../../game/systems/buildings';
import type { BuildingDef } from '../../game/types';
import { beginBuild, openSheet, useGame } from '../../store';
import { duration, percent } from '../../utils/format';
import { Button, CostList, Icon, Pill } from '../kit';
import { amount, blueprint, mainStats, statsAt, suggestSpot, type BuildEntry } from './logic';
import { RecipeFlow } from './RecipeFlow';
import { BuildingSprite } from './BuildingSprite';
import { buildNear } from './stage';
import css from './build.module.css';

const NEAR = { forest: 'Wald', water: 'Wasser', rock: 'Fels', fertile: 'fruchtbarem Boden' } as const;

/** Standort, Platzbedarf und Regeln in ganzen Sätzen. */
function siteNotes(def: BuildingDef): string[] {
  const notes: string[] = [];
  if (def.placement === 'nearWater') notes.push('Muss direkt am Wasser stehen.');
  if (def.placement === 'nearRock') notes.push('Muss direkt am Fels stehen.');
  if (def.adjacency) notes.push(`Je Feld ${NEAR[def.adjacency.terrain]} in der Nähe +${percent(def.adjacency.bonus)}, höchstens +${percent(def.adjacency.max)}.`);
  if (def.recipes && !def.region) notes.push(`Ein angrenzender Weg bringt +${percent(MAP.roadBonus)}.`);
  if (!def.region) notes.push(`Braucht ${def.size[0]} × ${def.size[1]} Felder${def.maxLevel > 1 ? `, ausbaubar bis Stufe ${def.maxLevel}` : ''}.`);
  return notes;
}

/** Bauplan: das Wichtigste auf einen Blick, Einzelheiten nach Antippen. */
export function BuildCard({ entry, reason, wanted }: { entry: BuildEntry; /** Anlass einer Empfehlung. */ reason?: string; /** Hierher wurde geführt: hervorheben und zeigen. */ wanted?: boolean }) {
  const state = useGame();
  const card = useRef<HTMLElement>(null);
  useEffect(() => { if (wanted) card.current?.scrollIntoView?.({ block: 'center' }); }, [wanted]);
  const [open, setOpen] = useState(false);
  const { def, count, max, cost, rank } = entry;
  const locked = rank === 3;
  const stats = mainStats(state, def.id);
  const plan = blueprint(state, def.id);
  const jobs = statsAt(state, plan, 1).filter((s) => s.key === 'jobs' || s.key === 'upkeep');
  const claimed = def.region ? state.regions[def.region].status === 'claimed' : false;

  return (
    <article className={css.card} data-rank={rank} data-wanted={wanted || undefined} ref={card} data-testid={`plan-${def.id}`}>
      {reason && <p className={css.ribbon}><Icon name="ui:star" size={16} />{reason}</p>}
      <button type="button" className={css.head} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={css.plate}><BuildingSprite type={def.id} width={84} height={72} dim={locked} />{locked && <Icon name="ui:lock" size={24} className={css.lock!} />}</span>
        <span className={css.info}>
          <span className={css.name}>
            <b>{def.name}</b>
            {count > 0 && <small>{Number.isFinite(max) && max > 1 ? `${count}/${max}` : `${count}×`}</small>}
          </span>
          {stats.length > 0
            ? stats.slice(0, open ? undefined : 2).map((s) => <span key={s.key} className={css.stat}><Icon name={s.icon} size={20} /><span><b>{s.text.startsWith('+') || s.text.startsWith('−') ? s.text : `+${s.text}`}</b> {s.label}</span></span>)
            : <span className={css.stat}>{def.description}</span>}
        </span>
        <Icon name={open ? 'ui:minus' : 'ui:info'} size={20} className={css.more!} />
      </button>
      {open && (
        <div className={css.details}>
          {stats.length > 0 && <p>{def.description}</p>}
          {def.workers && <p className={css.stat}><Icon name={`prof:${def.workers.profession}`} size={24} /><span>{jobs.find((s) => s.key === 'jobs')?.text} Arbeitsplätze für {PROFESSION_MAP[def.workers.profession].plural}{jobs.find((s) => s.key === 'upkeep') && `, ${amount(jobs.find((s) => s.key === 'upkeep')!.value)} Gold Unterhalt je Minute`}</span></p>}
          {plan.recipe && Object.keys(RECIPE_MAP[plan.recipe]?.inputs ?? {}).length > 0 && <RecipeFlow building={plan} recipe={plan.recipe} />}
          <ul>{siteNotes(def).map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      )}
      {locked ? <p className={css.reason}><Icon name="ui:lock" size={20} />{entry.reason}</p>
        : rank === 2 ? <p className={css.reason}><Icon name="ui:check" size={20} />{entry.reason}</p>
          : (
            <div className={css.buy}>
              <div>
                <CostList cost={cost} have={state.resources} />
                {def.buildTime > 0 && <Pill icon="ui:time">{duration(buildDuration(state, def.id, 1))}</Pill>}
              </div>
              {def.region
                ? <Button small variant="primary" icon="nav:map" disabled={!claimed} onClick={() => openSheet('region', { region: def.region! })}>Region</Button>
                : <Button variant="primary" icon="ui:hammer" disabled={rank !== 0} data-testid={`build-${def.id}`} onClick={() => beginBuild(def.id, suggestSpot(state, def.id, buildNear()))}>Bauen</Button>}
              {entry.reason && <p className={css.lack}>{entry.reason}</p>}
            </div>
          )}
      {locked && def.region && state.age >= def.age && (
        <Button small block variant="wood" icon="nav:map" onClick={() => openSheet('region', { region: def.region! })}>Region ansehen</Button>
      )}
    </article>
  );
}
