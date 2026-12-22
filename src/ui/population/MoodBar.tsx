import { POPULATION } from '../../game/data/balance';
import s from './population.module.css';

/** Stimmungsskala 0–100 mit Zeiger, Ziel und den beiden Schwellen für Zuzug und Abwanderung. */
export function MoodBar({ value, target }: { value: number; target: number }) {
  const cells = 20;
  return (
    <div className={s.moodBar} role="meter" aria-label="Zufriedenheit" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      {Array.from({ length: cells }, (_, i) => {
        const from = (i * 100) / cells;
        return <i key={i} data-on={value > from + 0.5} data-zone={from < POPULATION.declineBelowHappiness ? 'bad' : from < POPULATION.minHappinessForGrowth ? 'low' : from < 60 ? 'mid' : 'high'} />;
      })}
      <span className={s.moodTarget} style={{ left: `${target}%` }} aria-hidden />
    </div>
  );
}
