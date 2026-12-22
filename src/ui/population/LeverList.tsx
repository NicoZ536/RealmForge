import type { ReactNode } from 'react';
import type { HappinessFactorId } from '../../game/types';
import { FACTOR_NAMES } from '../effects';
import { Icon } from '../kit';
import { pull } from './actions';
import type { Lever } from './levers';
import s from './population.module.css';

export const points = (value: number): string => {
  const v = Math.abs(value);
  return `${value >= 0.05 ? '+' : value <= -0.05 ? '−' : '±'}${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })}`;
};

export function LeverList({ levers, empty }: { levers: readonly (Lever & { factor?: HappinessFactorId })[]; empty?: ReactNode }) {
  if (levers.length === 0) return empty ? <p className={s.note}>{empty}</p> : null;
  return (
    <ul className={s.levers}>
      {levers.map((lever) => {
        const body = (
          <>
            <Icon name={lever.icon} size={36} />
            <span className={s.leverText}>
              <b>{lever.text}</b>
              {lever.detail && <span>{lever.detail}</span>}
            </span>
            {lever.gain !== undefined && lever.gain >= 0.05 && (
              <span className={s.gain}>
                {lever.factor && <Icon name={`happy:${lever.factor}`} size={20} title={FACTOR_NAMES[lever.factor]} />}
                {points(lever.gain)}
              </span>
            )}
            <Icon name={lever.action ? 'ui:arrow-right' : 'ui:lock'} size={20} />
          </>
        );
        const { action } = lever;
        return (
          <li key={`${lever.factor ?? ''}${lever.id}`}>
            {action
              ? <button type="button" className={s.lever} onClick={() => pull(action, `${lever.detail ?? ''}, dafür ${points(lever.gain ?? 0)} Zufriedenheit.`)}>{body}</button>
              : <div className={s.lever} data-locked>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
