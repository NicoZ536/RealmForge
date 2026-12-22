import { useRef, useState } from 'react';
import { confirm, session, toast, type SlotId, type SlotMeta } from '../../store';
import { ActionButton, Button, Icon, Section } from '../kit';
import { SlotPicker } from './SlotPicker';
import { ageIcon, playtime, slotLine } from './text';
import styles from './saves.module.css';

const MAX_FILE = 12_000_000;

/** Spielstand aus Datei oder Text prüfen, Platz wählen, einspielen. */
export function ImportPanel({ initialSlot, onDone }: { initialSlot: SlotId | null; onDone: (slot: SlotId) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ text: string; meta: Omit<SlotMeta, 'slot'> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slot, setSlot] = useState<SlotId | null>(initialSlot ?? session.freeSlot());
  const [busy, setBusy] = useState(false);

  const check = async (source: string): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await session.previewImport(source);
    setBusy(false);
    if (result.ok) setFound({ text: source, meta: result.value });
    else {
      setFound(null);
      setError(result.error);
    }
  };
  const readFile = async (picked: File | undefined): Promise<void> => {
    if (!picked) return;
    if (picked.size > MAX_FILE) {
      setError('Diese Datei ist viel zu groß für einen Spielstand.');
      return;
    }
    try {
      await check(await picked.text());
    } catch {
      setError('Die Datei ließ sich nicht lesen.');
    }
  };
  const apply = async (): Promise<void> => {
    if (!found || slot === null) return;
    const { slots, slot: current } = session.getState();
    const old = slots.find((s) => s.slot === slot);
    if (old && !(await confirm({
      title: `Platz ${slot} überschreiben?`, icon: 'ui:import', danger: true, confirm: 'Überschreiben',
      text: `„${old.kingdomName}“ (Level ${old.level}) wird ersetzt. Der alte Stand bleibt als Sicherung erhalten.${current === slot ? ' Das laufende Spiel endet, und du kehrst ins Hauptmenü zurück.' : ''}`,
    }))) return;
    setBusy(true);
    const result = await session.importSave(found.text, slot);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(`„${result.value.kingdomName}“ liegt jetzt auf Platz ${slot}`, { tone: 'good', icon: 'ui:check', sound: 'place' });
    onDone(slot);
  };

  if (found) {
    return (
      <>
        <div className={`k-card k-card--good ${styles.found}`} data-testid="import-preview">
          <Icon name={ageIcon(found.meta.age)} size={48} />
          <span className={styles.text}>
            <b className={styles.title}>{found.meta.kingdomName}</b>
            <span>{slotLine(found.meta)}</span>
            <span className="k-hint">Regiert von {found.meta.rulerName} · Spielzeit {playtime(found.meta.playtime)}</span>
          </span>
        </div>
        <Section title="Auf welchen Platz?" icon="ui:save" />
        <SlotPicker value={slot} onChange={setSlot} />
        {error && <p className="k-block-reason" role="alert">{error}</p>}
        <div className={styles.apply}>
          <ActionButton variant="primary" icon="ui:import" blocker={slot === null ? 'Wähle einen Platz' : null} disabled={busy} onClick={() => void apply()} data-testid="import-apply">Einspielen</ActionButton>
          <Button block onClick={() => { setFound(null); setText(''); }}>Anderen Spielstand wählen</Button>
        </div>
      </>
    );
  }
  return (
    <>
      <p className={styles.lead}>Hole ein Reich zurück, das du früher exportiert hast, auch von einem anderen Gerät.</p>
      <input ref={file} type="file" accept=".txt,text/plain" hidden data-testid="import-file" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />
      <Button block variant="primary" icon="ui:import" disabled={busy} onClick={() => file.current?.click()}>Datei auswählen</Button>
      <label className={styles.paste}>
        <span>Oder den kopierten Text einfügen</span>
        <textarea rows={4} value={text} placeholder="RF1.…" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-testid="import-text" onChange={(e) => { setText(e.target.value); setError(null); }} />
      </label>
      {error && <p className="k-block-reason" role="alert">{error}</p>}
      <ActionButton blocker={null} disabled={busy || !text.trim()} onClick={() => void check(text)} data-testid="import-check">Text prüfen</ActionButton>
    </>
  );
}
