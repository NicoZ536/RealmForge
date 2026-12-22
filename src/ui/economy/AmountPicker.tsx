import { short } from '../../utils/format';
import { Slider, Stepper } from '../kit';
import { stepFor } from './insight';
import css from './economy.module.css';

const QUICK = [0.1, 0.25, 0.5, 1] as const;

/** Mengenwahl: Schrittwähler, Regler und Schnellmengen. */
export function AmountPicker({ value, max, onChange, label, all = 'Alles' }: { value: number; max: number; onChange: (next: number) => void; label: string; /** Beschriftung der größten Schnellmenge. */ all?: string }) {
  const off = max < 1;
  const step = stepFor(max);
  return (
    <div className={css.picker2}>
      <Stepper label={label} value={value} min={Math.min(1, max)} max={max} step={step}
        // Nach oben auf glatte Schritte einrasten, die Grenze selbst bleibt erreichbar.
        onChange={(next) => onChange(next >= max ? max : next <= 1 ? 1 : Math.max(1, Math.round(next / step) * step))} format={short} />
      <Slider label={label} value={value} min={off ? 0 : 1} max={Math.max(1, max)} step={1} onChange={(v) => { if (!off) onChange(Math.min(max, Math.round(v))); }} />
      <div className={css.quick}>
        {QUICK.map((q) => {
          const target = Math.max(1, Math.floor(max * q));
          return <button key={q} type="button" className={css.segment} disabled={off} aria-pressed={!off && value === target} onClick={() => onChange(target)}>{q === 1 ? all : `${q * 100} %`}</button>;
        })}
      </div>
    </div>
  );
}
