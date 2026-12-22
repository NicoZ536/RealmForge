import { useState, type PointerEvent, type ReactNode } from 'react';
import { AGES } from '../../game/data/ages';
import { BUILDING_MAP } from '../../game/data/buildings';
import { RESOURCE_MAP } from '../../game/data/resources';
import { derived } from '../../game/engine/derived';
import { meets, requirementText } from '../../game/engine/metrics';
import { entries } from '../../game/engine/resources';
import { buildBlocker, buildingCost, constructionQueue } from '../../game/systems/buildings';
import type { BuildingTypeId, Cost, GameState, IllustrationId, ResourceId } from '../../game/types';
import { beginBuild, goto, openSheet } from '../../store';
import { duration, rate } from '../../utils/format';
import { ActionButton, Button, CostList, Icon, Illustration, ProgressBar } from '../kit';
import { amount, buildingLock } from './insight';
import css from './economy.module.css';

export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');

/** Umschalter aus nebeneinanderliegenden Feldern (Einfachauswahl). */
export function Segments<T extends string | number>({ items, value, onChange, label, scroll }: {
  items: readonly { id: T; label: ReactNode; icon?: string; badge?: number; name?: string }[]; value: T | null; onChange: (id: T) => void; label: string; /** Seitlich schiebbar statt gleich breit. */ scroll?: boolean;
}) {
  return (
    <div className={cx(css.segments, scroll && css.segmentsScroll)} role="radiogroup" aria-label={label} data-scroll-x={scroll || undefined}>
      {items.map((it) => (
        <button key={it.id} type="button" role="radio" aria-checked={it.id === value} aria-label={it.name} className={css.segment} onClick={() => onChange(it.id)}>
          {it.icon && <Icon name={it.icon} size={20} />}
          <span>{it.label}</span>
          {!!it.badge && <span className={css.count}>{it.badge > 99 ? '99+' : it.badge}</span>}
        </button>
      ))}
    </div>
  );
}

/** Rate mit Richtung; `inverse` für Größen, bei denen Zuwachs schlecht ist. */
export function Net({ value, unit = '/min', flat }: { value: number; unit?: string; flat?: boolean }) {
  const text = rate(value);
  return <span className={cx(css.net, !flat && text !== '±0' && (value > 0 ? 'k-good' : 'k-bad'))}>{text}<small>{unit}</small></span>;
}

/** Warenliste „Icon Menge“ in einer Zeile, Mengen pro Minute. */
export function Goods({ cost, empty }: { cost: Cost; empty?: ReactNode }) {
  const list = entries(cost).filter(([, v]) => v > 0);
  if (list.length === 0) return <span className={css.goodsEmpty}>{empty}</span>;
  return (
    <span className={css.goods}>
      {list.map(([res, v]) => (
        <span key={res} className={css.good}><Icon name={`res:${res}`} size={24} title={RESOURCE_MAP[res].name} />{amount(v)}</span>
      ))}
    </span>
  );
}

export const Arrow = () => <Icon name="ui:arrow-right" size={20} title="wird zu" className={css.arrow} />;

const COLUMN = 3;

/** Säulen je Messwert, unten verankert, obere Kante betont. */
function columns(values: readonly number[], rows: number, low: number, high: number): number[] {
  const span = Math.max(1e-9, high - low);
  return values.map((v) => 1 + Math.round(((v - low) / span) * (rows - 2)));
}

/** Ab so vielen Messwerten ergibt ein Kursverlauf ein Bild. */
export const SPARK_MIN = 5;

/** Kleiner Kursverlauf aus ganzen Bildpunkten. */
export function Sparkline({ values, count = 14, rows = 10 }: { values: readonly number[]; count?: number; rows?: number }) {
  const list = values.slice(-count);
  if (list.length < SPARK_MIN) return <span style={{ width: count * COLUMN }} />;
  // Farbe nach dem gezeigten Verlauf; die Tendenz daneben blickt nach vorn und kann abweichen.
  const change = list.at(-1)! / list[0]! - 1;
  const tone = change > 0.01 ? 'up' : change < -0.01 ? 'down' : 'stable';
  const min = Math.min(...list), max = Math.max(...list);
  // Kleine Schwankungen sollen nicht wie Kursstürze aussehen: mindestens 20 % Spannweite.
  const middle = (min + max) / 2, half = Math.max((max - min) / 2, Math.abs(middle) * 0.1);
  const heights = columns(list, rows, middle - half, middle + half);
  return (
    <svg className={css.spark} data-tone={tone} width={count * COLUMN} height={rows * COLUMN} viewBox={`0 0 ${count} ${rows}`} shapeRendering="crispEdges" aria-hidden>
      {heights.map((h, i) => {
        const x = count - heights.length + i;
        return <g key={i}><rect className={css.sparkFill} x={x} y={rows - h} width={1} height={h} /><rect className={css.sparkLine} x={x} y={rows - h} width={1} height={1} /></g>;
      })}
    </svg>
  );
}

/** Großer Verlauf mit Bezugslinie; Antippen oder Ziehen zeigt den Wert eines Zeitpunkts. */
export function HistoryChart({ values, interval, format, baseline, label, empty }: {
  values: readonly number[]; /** Sekunden zwischen zwei Messwerten. */ interval: number; format: (v: number) => string;
  baseline?: { value: number; label: string }; label: string; empty: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  if (values.length < 2) return <p className={css.note}>{empty}</p>;
  const all = baseline ? [...values, baseline.value] : [...values];
  const max = Math.max(...all), min = Math.min(...all);
  const pad = Math.max((max - min) * 0.15, Math.abs(max) * 0.04, 1e-6);
  const low = min >= 0 ? Math.max(0, min - pad) : min - pad, high = max + pad;
  const rows = 28;
  const heights = columns(values, rows, low, high);
  const base = baseline ? rows - columns([baseline.value], rows, low, high)[0]! : null;
  const index = picked !== null && picked < values.length ? picked : values.length - 1;
  const ago = (values.length - 1 - index) * interval;
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(values.length - 1, Math.floor(((e.clientX - box.left) / box.width) * values.length))));
  };
  return (
    <figure className={css.chart}>
      <figcaption className={css.chartHead}>
        <span>{ago === 0 ? 'Jetzt' : `Vor ${duration(ago)}`}</span>
        <b>{format(values[index]!)}</b>
      </figcaption>
      <div className={css.plot} role="img" aria-label={`${label}: von ${format(values[0]!)} auf ${format(values[values.length - 1]!)}, tiefster Wert ${format(min)}, höchster ${format(max)}`}
        onPointerDown={pick} onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') pick(e); }} onPointerUp={() => setPicked(null)} onPointerCancel={() => setPicked(null)} onPointerLeave={() => setPicked(null)}>
        <div className={css.bars}>
          {heights.map((h, i) => <i key={i} data-on={picked === i || undefined} style={{ height: h * COLUMN }} />)}
        </div>
        {base !== null && <span className={css.baseline} style={{ top: base * COLUMN }}><span>{baseline!.label}</span></span>}
      </div>
      <div className={css.axis}><span>vor {duration((values.length - 1) * interval)}</span><span>jetzt</span></div>
    </figure>
  );
}

/** Gesperrter Bereich: Bild, Bedingungen mit Stand, Kosten und direkter Weg zum Bau. */
export function LockedFeature({ state, type, art, title, children }: { state: GameState; type: BuildingTypeId; art: IllustrationId; title: string; children: ReactNode }) {
  const def = BUILDING_MAP[type];
  const site = state.buildings.find((b) => b.type === type);
  const lock = buildingLock(state, type);
  const conditions = [
    { text: `Zeitalter erreichen: ${AGES[def.age]!.name}`, ok: state.age >= def.age },
    ...(def.requires ?? []).map((r) => ({ text: requirementText(r), ok: meets(state, r) })),
  ];
  const waiting = site ? constructionQueue(state).indexOf(site) >= derived(state).builderSlots : false;
  return (
    <div className={css.locked}>
      <div className={css.lockedArt}><Illustration id={art} /></div>
      <h2>{title}</h2>
      <p>{children}</p>
      {site ? (
        <div className={css.lockedBuild}>
          <p><b>{def.name}</b> {waiting ? 'wartet auf einen Bautrupp.' : `ist im Bau, noch ${duration(site.buildLeft)}.`}</p>
          <ProgressBar value={site.buildTotal > 0 ? 1 - site.buildLeft / site.buildTotal : 0} tone="gold" smooth={!waiting} />
          <Button block variant="wood" icon={`building:${type}`} onClick={() => openSheet('building', { uid: site.uid })}>Zur Baustelle</Button>
        </div>
      ) : (
        <div className={css.lockedBuild}>
          <ul className={css.conditions}>
            {conditions.map((c) => <li key={c.text} data-ok={c.ok}><Icon name={c.ok ? 'ui:check' : 'ui:lock'} size={24} />{c.text}</li>)}
          </ul>
          <div className={css.priceTag}><span>{def.name}</span><CostList cost={buildingCost(state, type, 1)} have={lock ? undefined : state.resources} /></div>
          {!lock && <ActionButton variant="primary" icon="ui:hammer" blocker={buildBlocker(state, type)} onClick={() => beginBuild(type)}>{def.name} bauen</ActionButton>}
          {state.age < def.age && <Button block variant="wood" icon="ui:crown" onClick={() => goto('age')}>Weg ins nächste Zeitalter</Button>}
        </div>
      )}
    </div>
  );
}

export function ResIcon({ res, size = 32 }: { res: ResourceId; size?: number }) {
  return <span className={css.slot} data-rarity={RESOURCE_MAP[res].rarity}><Icon name={`res:${res}`} size={size} /></span>;
}
