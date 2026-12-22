import { useState } from 'react';
import { ECONOMY, HAPPINESS } from '../../game/data/balance';
import { taxIncome } from '../../game/systems/economy';
import type { HappinessPart } from '../../game/systems/population';
import type { GameState, TaxLevel } from '../../game/types';
import { rate, short } from '../../utils/format';
import { FACTOR_NAMES } from '../effects';
import { Icon } from '../kit';
import { chooseTax } from './actions';
import { LeverList, points } from './LeverList';
import { ageName, bonusSources, factors, futureFactors, type Factor } from './insight';
import { coverage, leversFor } from './levers';
import s from './population.module.css';

/** Waage der Stimmung: jeder Faktor als Ausschlag nach links (drückt) oder rechts (hebt), aufklappbar mit Hebeln. */
export function MoodFactors({ state, parts, target }: { state: GameState; parts: HappinessPart[]; target: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = factors(state, parts);
  const base = parts.find((p) => p.id === 'base');
  const extras = parts.filter((p) => p.id === 'beauty' || p.id === 'bonus');
  const later = futureFactors(state);
  const reach = Math.max(...list.map((f) => Math.max(Math.abs(f.min), Math.abs(f.max))));
  const toggle = (id: string) => setOpen(open === id ? null : id);
  const sources = bonusSources(state, 'happiness.flat');
  return (
    <>
      {base && <div className={s.sumRow}><span>{base.label}<small>{base.hint}</small></span><b>{base.value}</b></div>}
      <ul className={s.factors}>
        {list.map((f) => (
          <li key={f.id} data-open={open === f.id}>
            <button type="button" className={s.factor} aria-expanded={open === f.id} onClick={() => toggle(f.id)}>
              <Icon name={`happy:${f.id}`} size={36} />
              <span className={s.factorText}>
                <span><b>{f.label}</b><b className={f.value >= 0.05 ? 'k-good' : f.value <= -0.05 ? 'k-bad' : 'k-muted'}>{points(f.value)}</b></span>
                <Balance factor={f} reach={reach} />
                <small>{f.hint}</small>
              </span>
              <Icon name="ui:arrow-right" size={20} className={s.fold} />
            </button>
            {open === f.id && <Detail state={state} factor={f} />}
          </li>
        ))}
        {extras.map((p) => {
          const id = p.id;
          const list = id === 'bonus' ? sources : [];
          return (
            <li key={id} data-open={open === id}>
              <button type="button" className={s.factor} aria-expanded={open === id} onClick={() => toggle(id)}>
                <Icon name={id === 'beauty' ? 'building:d_flowers' : 'ui:sparkle'} size={36} />
                <span className={s.factorText}>
                  <span><b>{p.label}</b><b className={p.value >= 0 ? 'k-good' : 'k-bad'}>{points(p.value)}</b></span>
                  <small>{p.hint}</small>
                </span>
                <Icon name="ui:arrow-right" size={20} className={s.fold} />
              </button>
              {open === id && (
                <div className={s.detail}>
                  {id === 'beauty'
                    ? <>
                      <p>Blumen, Laternen, Brunnen und Statuen erfreuen das Volk. Je mehr Bewohner, desto mehr Zierde braucht es. Höchstens +{HAPPINESS.beautyCap}.</p>
                      <LeverList levers={[{ id: 'decor', icon: 'building:d_flowers', text: 'Zierde aufstellen', action: { kind: 'build', category: 'decor' } }]} />
                    </>
                    : list.map((src) => <p key={src.name} className={s.source}>{src.name}<b className={src.value >= 0 ? 'k-good' : 'k-bad'}>{points(src.value)}</b></p>)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className={s.sumRow} data-total><span>Angestrebte Zufriedenheit</span><b>{Math.round(target)}</b></div>
      {later.length > 0 && (
        <ul className={s.later} aria-label="Spätere Ansprüche">
          {later.map((f) => <li key={f.id}><Icon name={`happy:${f.id}`} size={24} />{FACTOR_NAMES[f.id]}<small>{ageName(f.age)}</small></li>)}
        </ul>
      )}
    </>
  );
}

/** Balken von der Nulllinie aus, alle Faktoren im selben Maßstab; der helle Bereich zeigt, was möglich ist. */
function Balance({ factor: f, reach }: { factor: Factor; reach: number }) {
  const at = (v: number) => 50 + (v / reach) * 50;
  const [a, b] = f.value >= 0 ? [at(0), at(f.value)] : [at(f.value), at(0)];
  return (
    <span className={s.balance} aria-hidden>
      <i style={{ left: `${at(f.min)}%`, width: `${at(f.max) - at(f.min)}%` }} />
      <i data-tone={f.value >= 0 ? 'good' : 'bad'} style={{ left: `${a}%`, width: `${b - a}%` }} />
    </span>
  );
}

const EXPLAIN: Record<Factor['id'], string> = {
  food: 'Volle Teller sind das Mindeste. Brot und Fleisch bringen Abwechslung und heben die Stimmung weiter.',
  housing: 'Sind mehr als 90 % der Plätze belegt, wird es eng und die Freude am eigenen Heim schwindet.',
  taxes: 'Je höher der Steuersatz, desto größer der Unmut. Wähle, was dir wichtiger ist.',
  security: 'Bewaffnete Wachen schützen vor Räubern. Der Bedarf wächst mit jedem Bewohner.',
  religion: 'Jeder Bewohner möchte einen Ort zum Beten. Nur besetzte Gotteshäuser zählen.',
  entertainment: 'Märkte und Gasthäuser vertreiben die Langeweile, sofern dort jemand arbeitet.',
  health: 'Heiler halten das Volk gesund. Jedes Haus versorgt nur eine begrenzte Zahl Bewohner.',
  work: 'Pünktlicher Lohn, Beschäftigung und gute Ausbildung machen stolz auf die eigene Arbeit.',
};

function Detail({ state, factor: f }: { state: GameState; factor: Factor }) {
  const cover = coverage(state, f.id);
  const bonus = bonusSources(state, `happiness.${f.id}`);
  const levers = leversFor(state, f).sort((a, b) => Number(b.action !== null) - Number(a.action !== null) || (b.gain ?? 0) - (a.gain ?? 0));
  return (
    <div className={s.detail}>
      <p>{EXPLAIN[f.id]}</p>
      <p className={s.source}>Möglich sind<b>{points(f.min)} bis {points(f.max)}</b></p>
      {cover && <p className={s.source}>{f.id === 'security' ? 'Sicherheit' : 'Versorgte Bewohner'}<b>{short(Math.min(cover.have, f.id === 'security' ? Infinity : cover.need))} von {short(Math.ceil(cover.need))}</b></p>}
      {bonus.map((src) => <p key={src.name} className={s.source}>{src.name}<b className={src.value >= 0 ? 'k-good' : 'k-bad'}>{points(src.value)}</b></p>)}
      {f.id === 'taxes' ? <TaxChoice state={state} /> : <LeverList levers={levers} empty="Dieser Wunsch ist erfüllt." />}
    </div>
  );
}

function TaxChoice({ state }: { state: GameState }) {
  return (
    <div className={s.taxes} role="radiogroup" aria-label="Steuersatz">
      {ECONOMY.taxNames.map((name, i) => {
        const level = i as TaxLevel;
        const effect = HAPPINESS.tax[level];
        return (
          <button key={name} type="button" role="radio" aria-checked={state.economy.tax === level} onClick={() => chooseTax(level)}>
            <b>{name}</b>
            <span><Icon name="ui:happiness" size={20} title="Zufriedenheit" />{effect === 0 ? '±0' : points(effect)}</span>
            <span><Icon name="res:gold" size={20} title="Gold pro Minute" />{rate(taxIncome(state, level))}</span>
          </button>
        );
      })}
    </div>
  );
}
