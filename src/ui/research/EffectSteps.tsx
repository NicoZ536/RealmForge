import type { Effect } from '../../game/types';
import { effectText, isGood, modInfo } from '../effects';
import { Pill } from '../kit';

/** „+20 % → +40 % Holz sammeln“: Wirkung jetzt und nach dem nächsten Rang. */
export function stepText(effect: Effect, rank: number): string {
  const next = effectText(effect, rank + 1);
  const suffix = ` ${modInfo(effect.mod).label}`;
  const now = effectText(effect, rank);
  return rank > 0 && now.endsWith(suffix) ? `${now.slice(0, -suffix.length)} → ${next}` : next;
}

export function EffectSteps({ effects, rank }: { effects: readonly Effect[]; rank: number }) {
  return <span className="k-costs">{effects.map((e) => <Pill key={e.mod} tone={isGood(e) ? 'good' : 'bad'}>{stepText(e, rank)}</Pill>)}</span>;
}
