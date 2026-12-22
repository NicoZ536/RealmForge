import { useState } from 'react';
import { PRODUCTION } from '../../game/data/balance';
import { BUILDING_MAP } from '../../game/data/buildings';
import { RECIPE_MAP } from '../../game/data/recipes';
import { RESOURCE_MAP } from '../../game/data/resources';
import { entries } from '../../game/engine/resources';
import { availableRecipes, enqueueOrder, MAX_ORDERS, removeOrder, setRecipe } from '../../game/systems/buildings';
import { activeRecipe, batchInputs, batchOutputs, buildingSpeed, cheer } from '../../game/systems/production';
import type { Building, GameState, RecipeDef, RecipeId } from '../../game/types';
import { act, useGame } from '../../store';
import { duration, percent } from '../../utils/format';
import { recipeLock } from '../economy/insight';
import { ActionButton, Button, CostList, Icon, IconButton, ProgressBar, Section, Stepper } from '../kit';
import { amount, fullSpeed } from './logic';
import { RecipeFlow } from './RecipeFlow';
import css from './building.module.css';

const productIcon = (r: RecipeDef): string => `res:${entries(r.outputs)[0]?.[0] ?? 'gold'}`;
/** Ertrag mehrerer Durchläufe als Text, z. B. „30 Bretter“. */
const yields = (state: GameState, b: Building, r: RecipeDef, times: number): string =>
  entries(batchOutputs(state, b, r)).map(([res, n]) => `${amount(n * times)} ${RESOURCE_MAP[res].name}`).join(' und ');

/** Herstellung: laufender Durchlauf, Anfeuern, Ware wählen und begrenzte Aufträge vorziehen. */
export function ProductionPanel({ b }: { b: Building }) {
  const state = useGame();
  const choices = availableRecipes(state, b);
  const current = activeRecipe(b);
  const [ordering, setOrdering] = useState(false);
  const [wish, setWish] = useState<RecipeId | null>(null);
  const [times, setTimes] = useState(10);
  if (!current || choices.length === 0) {
    const known = (BUILDING_MAP[b.type].recipes ?? []).map((id) => RECIPE_MAP[id]!);
    return (
      <Section title="Herstellung" icon="ui:hammer">
        <ul className={css.locked} data-testid="recipes-locked">
          {known.map((r) => <li key={r.id}><Icon name={productIcon(r)} size={32} /><span><b>{r.name}</b>{recipeLock(state, r)}</span></li>)}
        </ul>
      </Section>
    );
  }

  const speed = buildingSpeed(state, b);
  const cheered = b.cheerUntil > state.time;
  const resting = !cheered && b.cheerReadyAt > state.time;
  const left = speed > 0 ? ((1 - b.progress) * current.duration) / speed : 0;
  const order = RECIPE_MAP[wish && choices.includes(wish) ? wish : (choices.find((id) => id !== b.recipe) ?? choices[0]!)]!;
  const orderSpeed = speed > 0 ? speed : fullSpeed(state, b);
  const inputs = batchInputs(state, b, order);

  return (
    <Section title="Herstellung" icon="ui:hammer" aside={speed > 0 ? undefined : 'bei voller Besetzung'}>
      <RecipeFlow building={b} recipe={current.id} {...(speed > 0 ? { speed } : {})} />
      {b.running && speed > 0 && !b.paused && (
        <div className={css.run}>
          {/* Sehr schnelle Durchläufe würden nur flackern. */}
          <ProgressBar smooth tone={cheered ? 'gold' : 'green'} value={current.duration / speed < 3 ? 1 : b.progress} label={current.duration / speed < 3 ? 'Läuft auf Hochtouren' : `${current.name}: noch ${duration(left)}`} />
        </div>
      )}
      {cheered ? <p className={css.cheered} role="status"><Icon name="ui:cheer" size={20} />Angefeuert: +{percent(PRODUCTION.cheerBonus)}, noch {duration(b.cheerUntil - state.time)}</p> : (
        <Button block small icon="ui:cheer" disabled={resting || speed <= 0 || b.paused} data-testid="cheer" onClick={() => act((s) => cheer(s, b.uid), { sound: 'coins' })}>
          {resting ? `Verschnaufpause, noch ${duration(b.cheerReadyAt - state.time)}` : `Anfeuern: +${percent(PRODUCTION.cheerBonus)} für ${duration(PRODUCTION.cheerDuration)}`}
        </Button>
      )}

      {choices.length > 1 && (
        <div className={css.recipes} role="radiogroup" aria-label="Ware wählen">
          {choices.map((id) => {
            const r = RECIPE_MAP[id]!;
            return (
              <button key={id} type="button" role="radio" aria-checked={b.recipe === id} data-testid={`recipe-${id}`} onClick={() => act((s) => setRecipe(s, b.uid, id))}>
                <b>{r.name}</b>
                <RecipeFlow building={b} recipe={id} {...(speed > 0 ? { speed } : {})} />
              </button>
            );
          })}
        </div>
      )}

      {b.queue.length > 0 && (
        <ol className={css.orders} aria-label="Aufträge">
          {b.queue.map((o, i) => {
            const r = RECIPE_MAP[o.recipe]!;
            return (
              <li key={`${i}${o.recipe}`}><Icon name={productIcon(r)} size={28} />
                <span>{i === 0 ? 'Jetzt: ' : ''}{yields(state, b, r, o.remaining)}<small>{speed > 0 ? `noch ${duration(((o.remaining - (i === 0 ? b.progress : 0)) * r.duration) / speed)}` : 'ruht'}</small></span>
                <IconButton icon="ui:close" label={`Auftrag ${r.name} streichen`} onClick={() => act((s) => removeOrder(s, b.uid, i))} /></li>
            );
          })}
        </ol>
      )}
      {choices.length > 1 && !ordering && (
        <Button block small icon="ui:queue" onClick={() => setOrdering(true)} data-testid="order-open">Auftrag dazwischenschieben</Button>
      )}
      {choices.length > 1 && ordering && (
        <div className={css.order}>
          <p>Aufträge haben Vorrang. Danach geht es weiter mit: {RECIPE_MAP[b.recipe ?? current.id]?.name}.</p>
          <div className={css.goods} role="radiogroup" aria-label="Ware des Auftrags">
            {choices.map((id) => <button key={id} type="button" role="radio" aria-checked={order.id === id} aria-label={RECIPE_MAP[id]!.name} onClick={() => setWish(id)}><Icon name={productIcon(RECIPE_MAP[id]!)} size={32} /></button>)}
          </div>
          <div className={css.orderRow}><span><b>{order.name}</b>{yields(state, b, order, times)} in {duration((times * order.duration) / orderSpeed)}</span>
            <Stepper label="Durchläufe" value={times} min={5} max={100} step={5} onChange={setTimes} format={(n) => `${n}×`} /></div>
          {entries(inputs).length > 0 && <div className={css.need}>Verbraucht <CostList cost={Object.fromEntries(entries(inputs).map(([res, n]) => [res, n * times]))} /></div>}
          <ActionButton variant="primary" blocker={b.queue.length >= MAX_ORDERS ? `Höchstens ${MAX_ORDERS} Aufträge zugleich` : null} data-testid="order-add"
            onClick={() => { if (act((s) => enqueueOrder(s, b.uid, order.id, times)).ok) setOrdering(false); }}>Auftrag geben</ActionButton>
        </div>
      )}
    </Section>
  );
}
