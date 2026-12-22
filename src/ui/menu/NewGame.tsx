import { useState } from 'react';
import { PRESTIGE } from '../../game/data/balance-prestige';
import { confirm, session, toast, type SlotId } from '../../store';
import { ActionButton, IconButton, Illustration, Section, Sheet } from '../kit';
import { SlotPicker } from './SlotPicker';
import { KINGDOM_NAMES, RULER_NAMES, suggest } from './text';
import styles from './menu.module.css';

function NameField({ label, value, names, onChange, testId }: { label: string; value: string; names: readonly string[]; onChange: (next: string) => void; testId: string }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.line}>
        <input className={styles.input} value={value} maxLength={PRESTIGE.nameLength} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" data-testid={testId}
          onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <IconButton icon="ui:rotate" label={`${label}: anderer Vorschlag`} onClick={(e) => { e.preventDefault(); onChange(suggest(names, value)); }} />
      </span>
    </label>
  );
}

export function NewGame({ onClose }: { onClose: () => void }) {
  const [kingdom, setKingdom] = useState(() => suggest(KINGDOM_NAMES, ''));
  const [ruler, setRuler] = useState(() => suggest(RULER_NAMES, ''));
  const [slot, setSlot] = useState<SlotId | null>(() => session.freeSlot());
  const [busy, setBusy] = useState(false);

  const blocker = !kingdom.trim() ? 'Dein Reich braucht einen Namen' : !ruler.trim() ? 'Wie heißt du, Majestät?' : slot === null ? 'Wähle einen Speicherplatz' : null;

  const start = async (): Promise<void> => {
    if (slot === null || busy) return;
    const old = session.getState().slots.find((s) => s.slot === slot);
    if (old && !(await confirm({
      title: 'Platz überschreiben?', icon: 'ui:warning', danger: true, confirm: 'Überschreiben',
      text: `Auf Platz ${slot} liegt „${old.kingdomName}“ (Level ${old.level}). Der alte Stand bleibt als Sicherung unter „Spielstände“ erhalten.`,
    }))) return;
    setBusy(true);
    const result = await session.newGame(slot, { kingdomName: kingdom.trim(), rulerName: ruler.trim() });
    if (!result.ok) {
      setBusy(false);
      toast(result.error, { tone: 'bad', icon: 'ui:warning', sound: 'error' });
    }
  };

  return (
    <Sheet title="Neues Reich" sub="Ein Feuer, ein Zelt und drei Siedler" onClose={onClose}
      footer={<ActionButton variant="primary" icon="ui:crown" blocker={blocker} disabled={busy} onClick={() => void start()} data-testid="start-game">Reich gründen</ActionButton>}>
      <div className={styles.banner}><Illustration id="settlers" /></div>
      <NameField label="Name deines Reichs" value={kingdom} names={KINGDOM_NAMES} onChange={setKingdom} testId="kingdom-name" />
      <NameField label="Dein Name" value={ruler} names={RULER_NAMES} onChange={setRuler} testId="ruler-name" />
      <Section title="Speicherplatz" icon="ui:save" />
      <SlotPicker value={slot} onChange={setSlot} />
    </Sheet>
  );
}
