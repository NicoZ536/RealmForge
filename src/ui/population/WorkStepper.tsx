import { useEffect, useRef } from 'react';
import { Icon, useHold } from '../kit';
import s from './population.module.css';

/** Minus/Plus für die Arbeiterliste: bleibt auch ohne freie Bewohner bei der Anzeige „besetzt/Plätze“. */
export function WorkStepper({ uid, value, max, canAdd, label, onChange }: {
  uid: number; value: number; max: number; /** Gibt es noch freie Bewohner? */ canAdd: boolean; label: string; onChange: (uid: number, next: number) => void;
}) {
  const latest = useRef({ value, max, canAdd });
  useEffect(() => { latest.current = { value, max, canAdd }; });
  const press = useHold((dir) => {
    const p = latest.current;
    if (dir === 1 ? p.value < p.max && p.canAdd : p.value > 0) onChange(uid, p.value + dir);
  });
  const button = (dir: 1 | -1, icon: string, name: string, disabled: boolean) => (
    <button type="button" className="k-btn k-btn--square" aria-label={`${label}: ${name}`} disabled={disabled} {...press(dir)}>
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
