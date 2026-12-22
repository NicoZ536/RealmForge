import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Cost, ResourceId } from '../../game/types';
import { RESOURCE_MAP } from '../../game/data/resources';
import { short } from '../../utils/format';
import { Icon } from './Icon';

const cls = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

export function Card({ tone, onClick, className, children, label }: {
  tone?: 'dim' | 'gold' | 'good' | 'bad'; onClick?: () => void; className?: string; children: ReactNode; label?: string;
}) {
  const name = cls('k-card', tone && `k-card--${tone}`, onClick && 'k-card--tap', className);
  return onClick
    ? <button type="button" className={name} onClick={onClick} aria-label={label}>{children}</button>
    : <div className={name}>{children}</div>;
}

export function Section({ title, icon, aside, children }: { title: string; icon?: string; aside?: ReactNode; children?: ReactNode }) {
  return (
    <section>
      <h2 className="k-section">
        {icon && <Icon name={icon} size={24} />}
        {title}
        {aside !== undefined && <span className="k-section__aside">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}

export function ProgressBar({ value, tone = 'green', label, thin, smooth }: {
  /** 0..1 */ value: number; tone?: 'green' | 'gold' | 'red' | 'blue' | 'purple'; label?: ReactNode; thin?: boolean; /** Bewegt sich im Sekundentakt der Simulation. */ smooth?: boolean;
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  // Beim Neustart eines Durchlaufs springt der Balken zurück, statt rückwärts zu laufen.
  const [last, setLast] = useState({ value: v, forward: true });
  if (last.value !== v) setLast({ value: v, forward: v >= last.value });
  return (
    <div className={cls('k-bar', tone !== 'green' && `k-bar--${tone}`, thin && 'k-bar--thin')} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cls('k-bar__fill', smooth && last.forward && 'k-bar__fill--smooth')} style={{ transform: `scaleX(${v})` }} />
      {label !== undefined && !thin && <span className="k-bar__label">{label}</span>}
    </div>
  );
}

/** Kostenliste; Fehlbeträge erscheinen rot mit vorhandenem Bestand. */
export function CostList({ cost, have, size = 22 }: { cost: Cost; have?: Record<ResourceId, number>; size?: number }) {
  const list = Object.entries(cost) as [ResourceId, number][];
  if (list.length === 0) return <span className="k-muted">Kostenlos</span>;
  return (
    <span className="k-costs">
      {list.map(([res, amount]) => {
        const lacking = have !== undefined && have[res] + 1e-6 < amount;
        return (
          <span key={res} className="k-cost" data-short={lacking} title={RESOURCE_MAP[res].name}>
            <Icon name={`res:${res}`} size={size} title={RESOURCE_MAP[res].name} />
            {lacking ? <span>{short(have[res])}<small>/{short(amount)}</small></span> : short(amount)}
          </span>
        );
      })}
    </span>
  );
}

export function Pill({ tone, icon, children }: { tone?: 'good' | 'bad' | 'gold' | 'dark'; icon?: string; children: ReactNode }) {
  return <span className={cls('k-pill', tone && `k-pill--${tone}`)}>{icon && <Icon name={icon} size={16} />}{children}</span>;
}

export function Row({ icon, label, hint, value, tone, onClick }: {
  icon?: string; label: ReactNode; hint?: ReactNode; value?: ReactNode; tone?: 'good' | 'bad'; onClick?: () => void;
}) {
  const content = (
    <>
      {icon && <Icon name={icon} size={24} />}
      <span>{label}{hint && <span className="k-hint" style={{ display: 'block' }}>{hint}</span>}</span>
      {value !== undefined && <span className={cls('k-row__value', tone && `k-${tone}`)}>{value}</span>}
    </>
  );
  return onClick
    ? <button type="button" className="k-row" onClick={onClick} style={{ width: '100%', background: 'none', border: 0, borderBottom: '2px dotted var(--paper-line)', textAlign: 'left', minHeight: 44 }}>{content}</button>
    : <div className="k-row">{content}</div>;
}

export function Empty({ icon, children }: { icon: string; children: ReactNode }) {
  return <div className="k-empty"><Icon name={icon} size={48} /><div>{children}</div></div>;
}

/** Zählt sanft auf den Zielwert. */
export function AnimatedNumber({ value, format = short }: { value: number; format?: (v: number) => string }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const length = document.documentElement.classList.contains('reduced-motion') ? 1 : 450;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / length);
      current.current = from + (value - from) * (1 - (1 - t) ** 3);
      if (t === 1) current.current = value;
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}
