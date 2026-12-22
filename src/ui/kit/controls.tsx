import { useCallback, useEffect, useRef, type ButtonHTMLAttributes, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Icon } from './Icon';

export type ButtonVariant = 'default' | 'primary' | 'gold' | 'danger' | 'wood';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: ButtonVariant;
  small?: boolean;
  block?: boolean;
  /** Icon-Schlüssel, z. B. `ui:hammer`. */
  icon?: string;
  /** Zweite, kleinere Zeile. */
  sub?: ReactNode;
}

const cls = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

export function Button({ variant = 'default', small, block, icon, sub, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cls('k-btn', variant !== 'default' && `k-btn--${variant}`, small && 'k-btn--small', block && 'k-btn--block', className)} {...rest}>
      {icon && <Icon name={icon} size={small ? 20 : 24} />}
      {(children || sub) && (
        <span>
          {children}
          {sub && <span className="k-btn__sub">{sub}</span>}
        </span>
      )}
    </button>
  );
}

/** Quadratischer Knopf; `label` ist Pflicht für Screenreader. */
export function IconButton({ icon, label, variant = 'default', className, ...rest }: Omit<ButtonProps, 'icon' | 'children' | 'sub'> & { icon: string; label: string }) {
  return (
    <button type="button" aria-label={label} className={cls('k-btn', 'k-btn--square', variant !== 'default' && `k-btn--${variant}`, className)} {...rest}>
      <Icon name={icon} size={24} />
    </button>
  );
}

/** Aktionsknopf mit sichtbarer Begründung, warum er gesperrt ist. */
export function ActionButton({ blocker, ...props }: ButtonProps & { blocker: string | null }) {
  return (
    <div>
      <Button block {...props} disabled={blocker !== null || props.disabled} />
      {blocker && <p className="k-block-reason">{blocker}</p>}
    </div>
  );
}

const HOLD_MS = 380;

/**
 * Antippen und Gedrückthalten für Zähler: Ein Schritt zählt erst beim Loslassen, damit Scrollen mit dem Finger auf dem
 * Knopf nichts verändert. Halten wiederholt immer schneller. Ergebnis: Ereignisse für den Knopf der jeweiligen Richtung.
 */
export function useHold(step: (dir: 1 | -1) => void) {
  const latest = useRef(step);
  useEffect(() => { latest.current = step; });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  const start = (dir: 1 | -1) => {
    stop();
    held.current = false;
    let delay = 200;
    const repeat = () => {
      held.current = true;
      latest.current(dir);
      delay = Math.max(45, delay * 0.82);
      timer.current = setTimeout(repeat, delay);
    };
    timer.current = setTimeout(repeat, HOLD_MS);
  };
  return (dir: 1 | -1) => ({
    onPointerDown: (e: ReactPointerEvent) => { if (e.button === 0) start(dir); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    // Nach einer Wiederholung folgt noch ein click: der zählt nicht mehr.
    onClick: () => {
      if (!held.current) latest.current(dir);
      held.current = false;
    },
  });
}

/** Minus/Plus mit Wiederholung bei gedrücktem Finger. */
export function Stepper({ value, min = 0, max, step = 1, onChange, label, format }: {
  value: number; min?: number; max: number; step?: number; onChange: (next: number) => void; label: string; format?: (v: number) => ReactNode;
}) {
  const latest = useRef({ value, min, max, step, onChange });
  useEffect(() => { latest.current = { value, min, max, step, onChange }; });
  const change = (dir: 1 | -1) => {
    const p = latest.current;
    const next = Math.min(p.max, Math.max(p.min, p.value + dir * p.step));
    if (next !== p.value) p.onChange(next);
  };
  const press = useHold(change);
  const button = (dir: 1 | -1, icon: string, text: string, disabled: boolean) => (
    <IconButton icon={icon} label={`${label}: ${text}`} disabled={disabled} {...press(dir)} />
  );
  return (
    <span className="k-stepper" role="group" aria-label={label}>
      {button(-1, 'ui:minus', 'weniger', value <= min)}
      <span className="k-stepper__value">{format ? format(value) : value}</span>
      {button(1, 'ui:plus', 'mehr', value >= max)}
    </span>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="k-toggle" onClick={() => onChange(!checked)} />;
}

export function Slider({ value, min = 0, max = 1, step = 0.05, onChange, label }: {
  value: number; min?: number; max?: number; step?: number; onChange: (next: number) => void; label: string;
}) {
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range" className="k-slider" aria-label={label} min={min} max={max} step={step} value={value}
      style={{ '--fill': `${fill}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export interface TabItem<T extends string> { id: T; label: string; icon?: string; badge?: number }

export function Tabs<T extends string>({ items, value, onChange }: { items: TabItem<T>[]; value: T; onChange: (id: T) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Nur die Leiste selbst rollt: scrollIntoView verschöbe auch die Bühne und ließe sie versetzt stehen.
  useEffect(() => {
    const strip = ref.current, tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (strip && tab) strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
  }, [value]);
  return (
    <div className="k-tabs" role="tablist" ref={ref}>
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className="k-tab" onClick={() => onChange(t.id)}>
          {t.icon && <Icon name={t.icon} size={20} />}
          {t.label}
          {!!t.badge && <span className="k-dot">{t.badge > 9 ? '9+' : t.badge}</span>}
        </button>
      ))}
    </div>
  );
}
