import { useCallback, useEffect, useRef } from 'react';
import { Icon } from '../kit';
import s from './population.module.css';

const HOLD_MS = 380;

/**
 * Minus/Plus für lange Listen: Ein Schritt zählt erst beim Loslassen, damit Scrollen mit dem Finger auf dem Knopf
 * niemanden versetzt. Gedrückt halten wiederholt.
 */
export function WorkStepper({ uid, value, max, canAdd, label, onChange }: {
  uid: number; value: number; max: number; /** Gibt es noch freie Bürger? */ canAdd: boolean; label: string; onChange: (uid: number, next: number) => void;
}) {
  const latest = useRef({ value, max, canAdd });
  useEffect(() => { latest.current = { value, max, canAdd }; });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressed = useRef(false);
  const held = useRef(false);

  const step = (dir: 1 | -1) => {
    const p = latest.current;
    if (dir === 1 ? p.value < p.max && p.canAdd : p.value > 0) onChange(uid, p.value + dir);
  };
  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pressed.current = false;
  }, []);
  useEffect(() => stop, [stop]);
  const press = (dir: 1 | -1) => {
    stop();
    pressed.current = true;
    held.current = false;
    let delay = 200;
    const repeat = () => {
      held.current = true;
      step(dir);
      delay = Math.max(50, delay * 0.82);
      timer.current = setTimeout(repeat, delay);
    };
    timer.current = setTimeout(repeat, HOLD_MS);
  };
  const button = (dir: 1 | -1, icon: string, name: string, disabled: boolean) => (
    <button
      type="button" className="k-btn k-btn--square" aria-label={`${label}: ${name}`} disabled={disabled}
      onPointerDown={(e) => { if (e.button === 0) press(dir); }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      // Nach einer Wiederholung folgt noch ein click: der zählt nicht mehr.
      onClick={() => { if (!held.current) step(dir); held.current = false; }}
    >
      <Icon name={icon} size={24} />
    </button>
  );
  return (
    <span className={s.stepper} role="group" aria-label={label}>
      {button(-1, 'ui:minus', 'einen Arbeiter abziehen', value <= 0)}
      <span className={s.stepperValue}><b>{value}</b>/{max}</span>
      {button(1, 'ui:plus', 'einen Arbeiter zuteilen', value >= max || !canAdd)}
    </span>
  );
}
