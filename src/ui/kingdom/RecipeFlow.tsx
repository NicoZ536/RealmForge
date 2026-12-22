import { RECIPE_MAP } from '../../game/data/recipes';
import { RESOURCE_MAP } from '../../game/data/resources';
import { entries } from '../../game/engine/resources';
import type { Building, Cost, RecipeId } from '../../game/types';
import { useGame } from '../../store';
import { Icon } from '../kit';
import { amount, flow, fullSpeed } from './logic';
import css from './build.module.css';

function Goods({ goods, sign }: { goods: Cost; sign: string }) {
  return entries(goods).map(([res, n]) => (
    <span key={res} className={css.good}>
      <Icon name={`res:${res}`} size={28} title={RESOURCE_MAP[res].name} />
      <b>{sign}{amount(n)}</b>
    </span>
  ));
}

/** Eingänge → Ausgänge je Minute. Ohne `speed` gilt volle Besetzung. */
export function RecipeFlow({ building, recipe, speed }: { building: Building; recipe: RecipeId; speed?: number }) {
  const state = useGame();
  const def = RECIPE_MAP[recipe];
  if (!def) return null;
  const { inputs, outputs } = flow(state, building, def, speed ?? fullSpeed(state, building));
  const free = entries(inputs).length === 0;
  return (
    <div className={css.flow}>
      {!free && <Goods goods={inputs} sign="−" />}
      {!free && <Icon name="ui:arrow-right" size={24} />}
      <Goods goods={outputs} sign="+" />
      <small>je Minute</small>
    </div>
  );
}
