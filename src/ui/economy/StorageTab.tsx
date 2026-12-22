import { useState } from 'react';
import { CATEGORY_NAMES, RESOURCES } from '../../game/data/resources';
import { capacity } from '../../game/engine/resources';
import type { GameState, ResourceCategory, ResourceDef } from '../../game/types';
import { openScreen, openSheet, useUi } from '../../store';
import { short } from '../../utils/format';
import { Button } from '../kit';
import { fillState, forecast, forecastText, knownResources, type Insight } from './insight';
import { Net, ResIcon, Segments } from './parts';
import css from './economy.module.css';

const SORTS = [
  { id: 'category', label: 'Art' }, { id: 'fill', label: 'Füllstand' }, { id: 'net', label: 'Änderung' }, { id: 'value', label: 'Wert' },
] as const;
type Sort = (typeof SORTS)[number]['id'];
const isSort = (v: unknown): v is Sort => SORTS.some((s) => s.id === v);

export function StorageTab({ state, insight }: { state: GameState; insight: Insight }) {
  const { rates } = insight;
  const wish = useUi((s) => s.params.sort);
  const [sort, setSort] = useState<Sort>(isSort(wish) ? wish : 'category');
  const known = knownResources(state);
  const share = (r: ResourceDef) => state.resources[r.id] / capacity(state, r.id);
  const sorted = sort === 'category' ? known : [...known].sort(
    sort === 'fill' ? (a, b) => share(b) - share(a)
      : sort === 'net' ? (a, b) => rates[a.id].net * a.baseValue - rates[b.id].net * b.baseValue
        : (a, b) => state.resources[b.id] * b.baseValue - state.resources[a.id] * a.baseValue,
  );
  const hidden = RESOURCES.filter((r) => r.age <= state.age && !known.includes(r)).length;
  const row = (r: ResourceDef) => {
    const rate = rates[r.id];
    const fill = fillState(state, r.id, insight);
    const ahead = forecast(state, r.id, insight);
    const soon = ahead && ahead.seconds < 1800 ? forecastText(ahead) : null;
    return (
      <li key={r.id}>
        <button type="button" className={css.stock} onClick={() => openSheet('resource', { res: r.id })}>
          <ResIcon res={r.id} />
          <span className={css.stockMain}>
            <span className={css.stockName}>
              <b>{r.name}</b>
              {soon && <em data-tone={ahead!.kind === 'empty' ? 'bad' : 'gold'}>{soon}</em>}
            </span>
            <span className={css.stockBar}><i data-tone={fill.full ? 'gold' : fill.low ? 'bad' : 'good'} style={{ transform: `scaleX(${fill.share})` }} /></span>
          </span>
          <span className={css.stockValue}>
            <b>{short(state.resources[r.id])}<small> / {short(capacity(state, r.id))}</small></b>
            {fill.full ? <em>voll</em> : <Net value={rate.net} />}
          </span>
        </button>
      </li>
    );
  };
  return (
    <>
      <Segments label="Lager sortieren" items={SORTS} value={sort} onChange={setSort} />
      {sort === 'net' && <p className={css.note}>Größter Verlust nach Warenwert zuerst.</p>}
      {sort === 'value' && <p className={css.note}>Wertvollster Bestand zuerst.</p>}
      {sort === 'category'
        ? (Object.keys(CATEGORY_NAMES) as ResourceCategory[]).map((cat) => {
          const list = sorted.filter((r) => r.category === cat);
          return list.length > 0 && (
            <section key={cat}>
              <h2 className={css.sign}>{CATEGORY_NAMES[cat]}</h2>
              <ul className={css.shelf}>{list.map(row)}</ul>
            </section>
          );
        })
        : <ul className={css.shelf}>{sorted.map(row)}</ul>}
      {hidden > 0 && <p className={css.note}>{hidden === 1 ? 'Eine Ware' : `${hidden} Waren`} dieses Zeitalters kennst du noch nicht.</p>}
      <Button block small icon="building:warehouse" onClick={() => { openScreen('kingdom'); openSheet('build', { category: 'economy' }); }}>Mehr Lagerplatz schaffen</Button>
    </>
  );
}
