import { useState, type PointerEvent } from 'react';
import { POPULATION } from '../../game/data/balance';
import { duration } from '../../utils/format';
import { moodAfter } from './insight';
import { moodLog } from './moodlog';
import s from './population.module.css';

const W = 360, H = 132, LEFT = 30, RIGHT = 10, TOP = 12, BOTTOM = 22;
/** Vorschau in Sekunden: Nach fünf Minuten ist die Angleichung praktisch abgeschlossen. */
const AHEAD = 300;
const LIMITS = [
  { at: POPULATION.minHappinessForGrowth, name: 'kein Zuzug', shift: -4 },
  { at: POPULATION.declineBelowHappiness, name: 'Abwanderung', shift: 13 },
] as const;

/** Achsenbereich: mindestens 20 Punkte hoch, auf Zehner gerundet, innerhalb 0–100. */
export function chartRange(values: readonly number[]): [number, number] {
  let low = Math.max(0, Math.floor((Math.min(...values) - 3) / 10) * 10), high = Math.min(100, Math.ceil((Math.max(...values) + 3) / 10) * 10);
  if (high - low < 20) { if (high < 100) high += 10; else low -= 10; }
  return [low, high];
}

/** Verlauf seit dem Laden und Vorschau auf das Ziel; Antippen oder Ziehen liest einzelne Werte ab. */
export function MoodChart({ now, value, target }: { now: number; value: number; target: number }) {
  const [probe, setProbe] = useState<number | null>(null);
  const past = [...moodLog.read().filter((p) => p.time < now).map((p) => ({ t: p.time - now, v: p.value })), { t: 0, v: value }];
  const span = Math.max(120, -past[0]!.t);
  const future = Array.from({ length: 31 }, (_, i) => ({ t: (i * AHEAD) / 30, v: moodAfter(value, target, (i * AHEAD) / 30) }));
  const [low, high] = chartRange([...past, ...future].map((p) => p.v).concat(target));
  const x = (t: number) => LEFT + ((t + span) / (span + AHEAD)) * (W - LEFT - RIGHT);
  const y = (v: number) => TOP + ((high - v) / (high - low)) * (H - TOP - BOTTOM);
  const line = (list: readonly { t: number; v: number }[]) => list.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const limits = LIMITS.filter((l) => l.at > low && l.at < high);
  const ticks = [low, (low + high) / 2, high];

  const read = (t: number): number => {
    if (t >= 0) return moodAfter(value, target, t);
    const i = past.findIndex((p) => p.t >= t);
    if (i <= 0) return past[0]!.v;
    const a = past[i - 1]!, b = past[i]!;
    return a.v + ((b.v - a.v) * (t - a.t)) / Math.max(1e-6, b.t - a.t);
  };
  const seek = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = (((e.clientX - box.left) / box.width) * W - LEFT) / (W - LEFT - RIGHT) * (span + AHEAD) - span;
    setProbe(Math.max(past[0]!.t, Math.min(AHEAD, t)));
  };
  const at = probe === null ? null : { t: Math.max(past[0]!.t, probe), v: read(probe) };
  const label = !at ? `In 1 Minute ${Math.round(moodAfter(value, target, 60))}, in 5 Minuten ${Math.round(moodAfter(value, target, 300))}`
    : Math.abs(at.t) < 3 ? `Jetzt ${Math.round(at.v)}` : at.t < 0 ? `Vor ${duration(-at.t)}: ${Math.round(at.v)}` : `In ${duration(at.t)}: ${Math.round(at.v)}`;
  return (
    <figure className={s.chart}>
      <figcaption>
        <span><i data-line="past" />Verlauf</span><span><i data-line="next" />Vorschau</span>
        <output>{label}</output>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Zufriedenheit jetzt ${Math.round(value)}, Ziel ${Math.round(target)}. ${label}`}
        onPointerDown={seek} onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'mouse') seek(e); }} onPointerLeave={() => setProbe(null)} onPointerUp={(e) => { if (e.pointerType === 'mouse') setProbe(null); }}>
        {ticks.map((v) => <g key={v}><path d={`M${LEFT} ${y(v)}H${W - RIGHT}`} className={s.gridLine} /><text x={LEFT - 6} y={y(v) + 5} textAnchor="end">{v}</text></g>)}
        {limits.map((l) => <path key={l.at} d={`M${LEFT} ${y(l.at)}H${W - RIGHT}`} className={s.limitLine} />)}
        {limits.map((l) => <text key={l.at} x={W - RIGHT} y={y(l.at) + l.shift} textAnchor="end" className={s.halo}>unter {l.at}: {l.name}</text>)}
        <path d={`${line(past)}L${x(0)} ${H - BOTTOM}L${x(past[0]!.t)} ${H - BOTTOM}Z`} className={s.areaPast} />
        <path d={line(future)} className={s.lineNext} />
        <path d={line(past)} className={s.linePast} />
        <path d={`M${x(0)} ${TOP}V${H - BOTTOM}`} className={s.nowLine} />
        <rect x={x(0) - 5} y={y(value) - 5} width={10} height={10} className={s.dot} />
        {at && <><path d={`M${x(at.t)} ${TOP}V${H - BOTTOM}`} className={s.probeLine} /><rect x={x(at.t) - 4} y={y(at.v) - 4} width={8} height={8} className={s.dot} /></>}
        <text x={x(0)} y={H - 5} textAnchor="middle">jetzt</text>
        <text x={W - RIGHT} y={H - 5} textAnchor="end">+5 min</text>
        {x(0) > 110 && <text x={LEFT} y={H - 5}>−{duration(span)}</text>}
      </svg>
    </figure>
  );
}
