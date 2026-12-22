import type { ReactNode } from 'react';
import { RESOURCE_MAP } from '../../game/data/resources';
import type { Cost, ResourceId } from '../../game/types';
import { long } from '../../utils/format';
import { Icon } from '../kit';
import type { Need } from './queries';
import css from './map.module.css';

/** Bedingungen als Liste mit Haken und Schloss. */
export function NeedList({ list }: { list: readonly Need[] }) {
  return (
    <ul className={css.needs}>
      {list.map((n) => (
        <li key={n.text} data-met={n.met}><Icon name={n.met ? 'ui:check' : 'ui:lock'} size={20} title={n.met ? 'Erfüllt' : 'Offen'} />{n.text}</li>
      ))}
    </ul>
  );
}

/** Waren als Satzteil, z. B. „1.200 Gold, 30 Eisen“. */
export const costText = (cost: Cost): string => (Object.entries(cost) as [ResourceId, number][]).map(([res, n]) => `${long(n)} ${RESOURCE_MAP[res].name}`).join(', ');

/** Ausbaustufen als Reihe von Nägeln. */
export function Pips({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <span className={css.pips} role="img" aria-label={`${label}: Stufe ${value} von ${max}`}>
      {Array.from({ length: max }, (_, i) => <i key={i} data-on={i < value} />)}
    </span>
  );
}

/** Zwei Kampfstärken im direkten Vergleich. */
export function PowerDuel({ us, foe, usLabel = 'Dein Heer', foeLabel }: { us: number; foe: number; usLabel?: string; foeLabel: string }) {
  const max = Math.max(us, foe, 1);
  return (
    <div className={css.duel}>
      <span><b>{long(us)}</b>{usLabel}</span>
      <span><b>{long(foe)}</b>{foeLabel}</span>
      <div className={css.duelBar} aria-hidden>
        <i data-side="us" style={{ transform: `scaleX(${us / max})` }} />
        <i data-side="foe" style={{ transform: `scaleX(${foe / max})` }} />
      </div>
    </div>
  );
}

/** Waren als beschriftete Marken. */
export function Goods({ list, amounts }: { list: readonly ResourceId[]; amounts?: Cost }) {
  return (
    <ul className={css.goods}>
      {list.map((res) => (
        <li key={res}><Icon name={`res:${res}`} size={24} />{RESOURCE_MAP[res].name}{amounts?.[res] !== undefined && <b>{long(amounts[res])}</b>}</li>
      ))}
    </ul>
  );
}

/** Überschrift mit Inhalt auf gefaltetem Pergament. */
export function Leaf({ title, icon, aside, tone, children }: { title: ReactNode; icon?: string; aside?: ReactNode; tone?: 'bad' | 'gold'; children: ReactNode }) {
  return (
    <section className={css.leaf} data-tone={tone}>
      <h3>{icon && <Icon name={icon} size={24} />}<span>{title}</span>{aside !== undefined && <small>{aside}</small>}</h3>
      {children}
    </section>
  );
}
