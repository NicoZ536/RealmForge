import { useState } from 'react';
import { PRESTIGE } from '../../game/data/balance-prestige';
import { HERITAGE_MAP } from '../../game/data/prestige';
import { heritageChoices, type PrestigePreview } from '../../game/systems/prestige';
import { claimableCount } from '../../game/systems/quests';
import type { GameState } from '../../game/types';
import { openSheet } from '../../store';
import { EffectList } from '../effects';
import { Icon, Illustration, Section } from '../kit';
import { HERITAGE_ICON } from './icons';
import css from './sheets.module.css';

export interface DynastyDraft { rulerName: string; kingdomName: string; heritage: string | null }

const KEEP: readonly [string, string][] = [['ui:legacy', 'Vermächtnispunkte und Vermächtnisse'], ['ui:trophy', 'Errungenschaften'], ['nav:research', 'Dynastie-Chronik'], ['ui:gear', 'Einstellungen']];
const LOSE: readonly [string, string][] = [
  ['ui:home', 'Gebäude und Einwohner'], ['ui:storage', 'Waren und Gold'], ['tech:science', 'Forschung und Zeitalter'], ['ui:star', 'Level und Talente'],
  ['nav:map', 'Regionen und Verträge'], ['ui:sword', 'Truppen und Weltwunder'], ['ui:quest', 'Laufende Aufgaben'],
];
const points = (v: number) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function FoundDynasty({ state, preview, draft, onChange }: { state: GameState; preview: PrestigePreview; draft: DynastyDraft; onChange: (next: DynastyDraft) => void }) {
  const [open, setOpen] = useState(!preview.available);
  const waiting = claimableCount(state);
  const current = HERITAGE_MAP[state.prestige.heritage ?? ''];
  return (
    <>
      <div className={css.hero}>
        <div className={css.heroArt}><Illustration id="dynasty" /></div>
        <div className={css.heroText}>
          {preview.available
            ? <><h2>+{preview.points} Vermächtnispunkte</h2><p>erhält deine Familie, wenn du jetzt übergibst</p></>
            : <><h2>Die Krone weitergeben</h2><p>Jede Dynastie macht die nächste stärker</p></>}
        </div>
      </div>
      {!preview.available && <p className={css.locked}><Icon name="ui:lock" size={24} />{preview.reason}.</p>}

      <button type="button" className={css.fold} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="ui:scroll" size={24} /><span>So setzen sich die Punkte zusammen</span><Icon name={open ? 'ui:minus' : 'ui:plus'} size={20} />
      </button>
      {open && (
        <ul className={css.breakdown}>
          {preview.breakdown.map((p) => <li key={p.label}><span>{p.label}</span><b>{points(p.points)}</b></li>)}
          {preview.breakdown.length === 0 && <li><span>Noch nichts gesammelt</span></li>}
          <li className={css.sum}><span>{preview.available ? 'Summe, abgerundet' : 'Zählt, sobald du gründen kannst'}</span>{preview.available && <b>{preview.points}</b>}</li>
        </ul>
      )}

      {preview.available && waiting > 0 && (
        <button type="button" className={css.warn} onClick={() => openSheet('quests', {})}>
          <Icon name="ui:warning" size={36} />
          <span><strong>{waiting === 1 ? 'Eine Belohnung wartet' : `${waiting} Belohnungen warten`} noch</strong>Hole sie vor der Gründung ab, offene Aufgaben verfallen.</span>
          <Icon name="ui:arrow-right" size={20} />
        </button>
      )}

      <div className={css.fate}>
        <section data-tone="good"><h3>Das bleibt</h3><ul>{KEEP.map(([icon, text]) => <li key={text}><Icon name={icon} size={24} />{text}</li>)}</ul></section>
        <section data-tone="bad"><h3>Das vergeht</h3><ul>{LOSE.map(([icon, text]) => <li key={text}><Icon name={icon} size={24} />{text}</li>)}</ul></section>
      </div>
      {current && <p className={css.heritageNow}><Icon name={HERITAGE_ICON[current.id] ?? 'ui:legacy'} size={24} /><span>Dein jetziges Erbe „{current.name}“ weicht dem neuen.</span></p>}

      <Section title={preview.available ? 'Wähle eine Erbschaft' : 'Diese Erbschaften stehen bereit'} icon="ui:crown">
        <div role={preview.available ? 'radiogroup' : undefined} aria-label="Erbschaft" className={css.heritages}>
          {heritageChoices(state).map((h) => {
            const body = (
              <>
                <Icon name={HERITAGE_ICON[h.id] ?? 'ui:legacy'} size={48} />
                <span><strong>{h.name}</strong><em>{h.description}</em><EffectList effects={h.effects} /></span>
              </>
            );
            return preview.available
              ? <button key={h.id} type="button" role="radio" aria-checked={draft.heritage === h.id} className={css.heritage} onClick={() => onChange({ ...draft, heritage: h.id })}>{body}</button>
              : <div key={h.id} className={css.heritage}>{body}</div>;
          })}
        </div>
      </Section>

      {preview.available && (
        <Section title="Die neue Herrschaft" icon="ui:scroll">
          <div className={css.names}>
            <label>Name der Herrscherin oder des Herrschers
              <input type="text" value={draft.rulerName} maxLength={PRESTIGE.nameLength} autoComplete="off" autoCorrect="off" enterKeyHint="done" onChange={(e) => onChange({ ...draft, rulerName: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </label>
            <label>Name des Reiches
              <input type="text" value={draft.kingdomName} maxLength={PRESTIGE.nameLength} autoComplete="off" autoCorrect="off" enterKeyHint="done" onChange={(e) => onChange({ ...draft, kingdomName: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </label>
          </div>
          <p className={css.note}>Vor der Gründung wird dein Reich gesichert.</p>
        </Section>
      )}
    </>
  );
}
