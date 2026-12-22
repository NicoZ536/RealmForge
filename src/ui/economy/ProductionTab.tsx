import { useEffect, useRef, useState } from 'react';
import { BUILDING_MAP } from '../../game/data/buildings';
import { RECIPE_MAP } from '../../game/data/recipes';
import { entries } from '../../game/engine/resources';
import { slotsOf } from '../../game/engine/staffing';
import { availableRecipes, setPaused, setPriority, setRecipe } from '../../game/systems/buildings';
import { batchInputs, batchOutputs, buildingSpeed } from '../../game/systems/production';
import type { ActionResult, BuildingTypeId, Cost, GameState, Priority, RecipeId } from '../../game/types';
import { act, goto, openSheet, useUi } from '../../store';
import { percent } from '../../utils/format';
import { Button, Empty, Icon, ProgressBar } from '../kit';
import { groupShops, shopText, type Insight, type ShopGroup, type Workshop } from './insight';
import { Arrow, cx, Goods, Segments } from './parts';
import css from './economy.module.css';

type Filter = 'all' | 'trouble' | 'production' | 'processing' | 'other';
const FILTERS: Record<Filter, (g: ShopGroup) => boolean> = {
  all: () => true,
  trouble: (g) => g.trouble,
  production: (g) => BUILDING_MAP[g.type].category === 'production' || BUILDING_MAP[g.type].category === 'regional',
  processing: (g) => BUILDING_MAP[g.type].category === 'processing',
  other: (g) => !['production', 'regional', 'processing'].includes(BUILDING_MAP[g.type].category),
};
const LABELS: Record<Filter, string> = { all: 'Alle', trouble: 'Gebremst', production: 'Rohstoffe', processing: 'Handwerk', other: 'Weitere' };

const PRIORITIES = [{ id: 0, label: 'Niedrig' }, { id: 1, label: 'Normal' }, { id: 2, label: 'Hoch' }] as const;

/** Mengen gleicher Rezepte zusammenzählen, gewichtet mit dem tatsächlichen Fluss. */
function chains(shops: readonly Workshop[]): { id: RecipeId; count: number; inputs: Cost; outputs: Cost }[] {
  const map = new Map<RecipeId, { id: RecipeId; count: number; inputs: Cost; outputs: Cost }>();
  for (const s of shops) {
    if (!s.recipe) continue;
    const line = map.get(s.recipe.id) ?? { id: s.recipe.id, count: 0, inputs: {}, outputs: {} };
    line.count++;
    for (const [res, v] of entries(s.inputs)) line.inputs[res] = (line.inputs[res] ?? 0) + v * s.flow;
    for (const [res, v] of entries(s.outputs)) line.outputs[res] = (line.outputs[res] ?? 0) + v * s.flow;
    map.set(line.id, line);
  }
  return [...map.values()];
}

const loadTone = ({ load, worst }: ShopGroup) => (load >= 0.75 ? 'green' : load >= 0.4 || worst.state === 'storageFull' ? 'gold' : 'red');

export function ProductionTab({ state, insight }: { state: GameState; insight: Insight }) {
  const wish = useUi((s) => s.params.type) as BuildingTypeId | undefined;
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<BuildingTypeId | null>(wish ?? null);
  const groups = groupShops(insight.shops);
  if (groups.length === 0) {
    return (
      <Empty icon="building:lumberjack">
        <p>In deinem Reich wird noch nichts hergestellt. Ein Holzfällerlager, ein Brunnen und eine Farm sind ein guter Anfang.</p>
        <Button variant="primary" icon="ui:hammer" style={{ marginTop: 12 }} onClick={() => goto('build')}>Betrieb errichten</Button>
      </Empty>
    );
  }
  const trouble = groups.filter(FILTERS.trouble).length;
  const filters = (Object.keys(FILTERS) as Filter[]).filter((f) => f === 'all' || f === filter || groups.some(FILTERS[f]));
  const shown = groups.filter(FILTERS[filter]);
  return (
    <>
      {filters.length > 2 && (
        <Segments scroll label="Betriebe filtern" value={filter} onChange={setFilter}
          items={filters.map((id) => ({ id, label: LABELS[id], badge: id === 'trouble' ? trouble : undefined }))} />
      )}
      {shown.length === 0 && <Empty icon="ui:happy">Alle Betriebe laufen ungestört.</Empty>}
      <ul className={css.shops}>
        {shown.map((g) => (
          <ShopRow key={g.type} state={state} group={g} insight={insight} open={open === g.type} focus={wish === g.type} onToggle={() => setOpen(open === g.type ? null : g.type)} />
        ))}
      </ul>
      <p className={css.note}>Mengen pro Minute. Bei knappen Waren werden Betriebe mit hoher Priorität zuerst beliefert.</p>
    </>
  );
}

function ShopRow({ state, group, insight, open, focus, onToggle }: { state: GameState; group: ShopGroup; insight: Insight; open: boolean; focus: boolean; onToggle: () => void }) {
  const def = BUILDING_MAP[group.type];
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (focus) ref.current?.scrollIntoView({ block: 'start' }); }, [focus]);
  const n = group.shops.length;
  const paused = group.shops.filter((s) => s.state === 'paused').length;
  const lines = chains(group.shops);
  return (
    <li className={css.shop} data-open={open || undefined} ref={ref}>
      <button type="button" className={css.shopHead} aria-expanded={open} onClick={onToggle}>
        <span className={css.shopArt}><Icon name={`building:${group.type}`} size={56} />{n > 1 && <span className={css.times}>×{n}</span>}</span>
        <span className={css.shopMain}>
          <span className={css.shopName}><b>{def.name}</b><span>{percent(group.load)}</span></span>
          <ProgressBar value={group.load} tone={loadTone(group)} thin />
          {lines.map((l) => (
            <span key={l.id} className={css.chain}>
              {entries(l.inputs).length > 0 && <><Goods cost={l.inputs} empty={<Stopped cost={l.inputs} />} /><Arrow /></>}
              <Goods cost={l.outputs} empty={<Stopped cost={l.outputs} />} />
            </span>
          ))}
          {lines.length === 0 && <span className="k-hint">Kein Rezept gewählt</span>}
          {group.trouble && <span className={cx(css.trouble, (group.worst.state === 'fewWorkers' || group.worst.state === 'storageFull') && css.mild)}>{shopText(state, group.worst, insight)}</span>}
          {paused > 0 && <span className="k-hint">{n === 1 ? 'Angehalten' : `${paused} von ${n} angehalten`}</span>}
        </span>
      </button>
      {open && <Controls state={state} shops={group.shops} insight={insight} />}
    </li>
  );
}

/** Steht der Fluss still, zeigt die Kette trotzdem, worum es geht. */
const Stopped = ({ cost }: { cost: Cost }) => (
  <span className={cx(css.goods, css.stopped)}>{entries(cost).map(([res]) => <span key={res} className={css.good}><Icon name={`res:${res}`} size={24} />0</span>)}</span>
);

/** Kopie des Reichs, in der die gewählten Gebäude arbeiten; unbesetzte gelten als voll besetzt. */
const inOperation = (state: GameState, uids: readonly number[]): GameState => ({
  ...state, buildings: state.buildings.map((b) => (uids.includes(b.uid) ? { ...b, paused: false, workers: b.workers || slotsOf(b) } : b)),
});

/** Regler für ein einzelnes Gebäude oder alle gleicher Art. */
function Controls({ state, shops, insight }: { state: GameState; shops: readonly Workshop[]; insight: Insight }) {
  const [uid, setUid] = useState<number | null>(null);
  const one = shops.length === 1 ? shops[0]! : (shops.find((s) => s.b.uid === uid) ?? null);
  const chosen = one ? [one] : shops;
  const same = <T,>(read: (s: Workshop) => T): T | null => (chosen.every((s) => read(s) === read(chosen[0]!)) ? read(chosen[0]!) : null);
  const each = (action: (s: GameState, uid: number) => ActionResult) => act((s) => {
    for (const c of chosen) {
      const result = action(s, c.b.uid);
      if (!result.ok) return result;
    }
    return { ok: true, value: undefined };
  }, { sound: 'tap' });
  const allPaused = chosen.every((s) => s.b.paused);
  const recipes = availableRecipes(state, chosen[0]!.b);
  const current = same((s) => s.b.recipe);
  const order = one?.b.queue[0];
  const sample = chosen[0]!.b;
  // Angehaltene oder unbesetzte Betriebe hätten Tempo 0; gezeigt wird, was sie bei der Wiederaufnahme schaffen.
  const model = chosen.some((s) => s.b.paused || s.b.workers === 0) ? inOperation(state, chosen.map((s) => s.b.uid)) : state;
  const perMinute = (id: RecipeId) => {
    const recipe = RECIPE_MAP[id]!;
    const inputs: Cost = {}, outputs: Cost = {};
    for (const { b } of chosen) {
      const times = (60 / recipe.duration) * buildingSpeed(model, b);
      for (const [res, v] of entries(batchInputs(state, b, recipe))) inputs[res] = (inputs[res] ?? 0) + v * times;
      for (const [res, v] of entries(batchOutputs(state, b, recipe))) outputs[res] = (outputs[res] ?? 0) + v * times;
    }
    return { inputs, outputs };
  };
  return (
    <div className={css.controls}>
      {shops.length > 1 && (
        <div className={css.pickers} role="radiogroup" aria-label="Gebäude wählen">
          <button type="button" role="radio" aria-checked={uid === null} className={css.picker} onClick={() => setUid(null)}><b>Alle</b><span>{shops.length} Gebäude</span></button>
          {shops.map((s) => (
            <button key={s.b.uid} type="button" role="radio" aria-checked={uid === s.b.uid} className={css.picker} data-state={s.state === 'ok' ? 'ok' : s.state === 'paused' ? 'off' : 'bad'} onClick={() => setUid(s.b.uid)}>
              <b>Stufe {s.b.level}</b><span>{percent(s.load)}</span>
            </button>
          ))}
        </div>
      )}
      {one && <p className={css.controlText}>{shops.length === 1 && <>Stufe {one.b.level}. </>}{shopText(state, one, insight)}.</p>}
      <div className={css.control}>
        <span className={css.controlLabel}>Priorität</span>
        <Segments label="Priorität" items={PRIORITIES} value={same((s) => s.b.priority)} onChange={(p) => each((s, id) => setPriority(s, id, p as Priority))} />
      </div>
      {recipes.length > 1 && (
        <div className={css.recipes} role="radiogroup" aria-label="Rezept">
          <span className={css.controlLabel}>{current === null && chosen.length > 1 ? 'Rezepte gemischt' : 'Rezept'}<small>mögliche Menge pro Minute</small></span>
          {recipes.map((id) => {
            const flow = perMinute(id);
            return (
              <button key={id} type="button" role="radio" aria-checked={current === id} className={css.recipe} onClick={() => each((s, u) => setRecipe(s, u, id))}>
                <span className={css.radio} aria-hidden />
                <span>
                  <b>{RECIPE_MAP[id]!.name}</b>
                  <span className={css.chain}>
                    {entries(flow.inputs).length > 0 && <><Goods cost={flow.inputs} empty={<Stopped cost={flow.inputs} />} /><Arrow /></>}
                    <Goods cost={flow.outputs} empty={<Stopped cost={flow.outputs} />} />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {order && order.remaining !== 0 && (
        <p className={css.controlText}>Vorrang hat gerade der Auftrag „{RECIPE_MAP[order.recipe]?.name}“{order.remaining > 0 ? `, noch ${order.remaining}×` : ''}.</p>
      )}
      <div className={css.controlButtons}>
        <Button small variant={allPaused ? 'primary' : 'default'} icon={allPaused ? 'ui:play' : 'ui:pause'} onClick={() => each((s, id) => setPaused(s, id, !allPaused))}>
          {allPaused ? 'Fortsetzen' : chosen.length > 1 ? 'Alle anhalten' : 'Anhalten'}
        </Button>
        {one ? <Button small icon={`building:${sample.type}`} onClick={() => openSheet('building', { uid: one.b.uid })}>Gebäude</Button>
          : <Button small icon="ui:population" onClick={() => goto('workers')}>Arbeiter</Button>}
      </div>
    </div>
  );
}
