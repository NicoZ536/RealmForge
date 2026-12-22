import { useState } from 'react';
import { SLOTS, session, toast, useSession, type SlotId, type SlotMeta } from '../../store';
import { short } from '../../utils/format';
import { Button, Icon, IconButton, Pill, Sheet } from '../kit';
import { ImportPanel } from '../menu/ImportPanel';
import { SlotActions } from '../menu/SlotActions';
import { ago, ageIcon, playtime, slotLine } from '../menu/text';
import styles from '../menu/saves.module.css';
import type { SheetProps } from '../shell/SheetHost';

/** Alle Spielstände; aus dem Hauptmenü und aus dem laufenden Spiel erreichbar. */
export function SavesSheet({ slot: wanted, onClose }: SheetProps<'saves'>) {
  const slots = useSession((s) => s.slots);
  const playing = useSession((s) => (s.phase === 'playing' ? s.slot : null));
  const persistent = useSession((s) => s.persistent);
  const problem = useSession((s) => s.saveError);
  const [open, setOpen] = useState<SlotId | null>(wanted ?? playing ?? (slots.length === 1 ? slots[0]!.slot : null));
  const [importing, setImporting] = useState<{ slot: SlotId | null } | null>(null);

  if (importing) {
    return (
      <Sheet key="import" title="Spielstand einspielen" lead={<IconButton icon="ui:arrow-left" label="Zurück zu den Spielständen" onClick={() => setImporting(null)} />} onClose={onClose}>
        <ImportPanel initialSlot={importing.slot} onDone={(done) => { setImporting(null); setOpen(done); }} />
      </Sheet>
    );
  }
  return (
    <Sheet title="Spielstände" sub={persistent ? 'Dein Reich sichert sich beim Spielen von selbst' : undefined} onClose={onClose}
      footer={<Button block icon="ui:import" data-testid="open-import" onClick={() => setImporting({ slot: null })}>Spielstand einspielen</Button>}>
      {!persistent && <p className={styles.warn}><Icon name="ui:warning" size={24} /><span>Dieser Browser speichert nichts dauerhaft. Exportiere dein Reich, bevor du die Seite schließt.</span></p>}
      {problem && playing !== null && <p className={styles.warn} role="alert"><Icon name="ui:warning" size={24} /><span>{problem}</span></p>}
      {SLOTS.map((slot) => {
        const meta = slots.find((s) => s.slot === slot);
        return meta
          ? <Filled key={slot} meta={meta} current={slot === playing} open={open === slot} onToggle={() => setOpen(open === slot ? null : slot)} />
          : <Free key={slot} slot={slot} copy={playing !== null} onImport={() => setImporting({ slot })} onCopied={() => setOpen(slot)} />;
      })}
    </Sheet>
  );
}

function Filled({ meta, current, open, onToggle }: { meta: SlotMeta; current: boolean; open: boolean; onToggle: () => void }) {
  return (
    <section className={styles.slot} data-open={open} data-current={current}>
      <button type="button" className={styles.head} aria-expanded={open} data-testid={`slot-${meta.slot}`} onClick={onToggle}>
        <span className={styles.picture}><Icon name={ageIcon(meta.age)} size={48} /><i>{meta.slot}</i></span>
        <span className={styles.text}>
          <b className={styles.title}>{meta.kingdomName}</b>
          <span>{slotLine(meta)}</span>
          <span className="k-hint">{current ? 'Wird gerade gespielt' : `Zuletzt ${ago(meta.savedAt)}`}</span>
        </span>
        <Icon name={open ? 'ui:minus' : 'ui:plus'} size={20} />
      </button>
      {open && (
        <>
          <p className={styles.facts}>
            <Pill icon="ui:crown">{meta.rulerName}</Pill>
            <Pill icon="ui:population">{short(meta.population)} Einwohner</Pill>
            <Pill icon="ui:time">{playtime(meta.playtime)}</Pill>
            {meta.dynasty > 0 && <Pill icon="ui:legacy" tone="gold">{meta.dynasty + 1}. Dynastie</Pill>}
          </p>
          <SlotActions meta={meta} />
        </>
      )}
    </section>
  );
}

function Free({ slot, copy, onImport, onCopied }: { slot: SlotId; copy: boolean; onImport: () => void; onCopied: () => void }) {
  const [busy, setBusy] = useState(false);
  const duplicate = async (): Promise<void> => {
    setBusy(true);
    const source = await session.exportSave();
    const result = source.ok ? await session.importSave(source.value.text, slot) : source;
    setBusy(false);
    if (result.ok) {
      toast(`Eine Kopie liegt auf Platz ${slot}`, { tone: 'good', icon: 'ui:save', sound: 'place' });
      onCopied();
    } else toast(result.error, { tone: 'bad', icon: 'ui:warning', sound: 'error' });
  };
  return (
    <div className={styles.free}>
      <span className={styles.number}>{slot}</span>
      <span className={styles.text}>Freier Platz</span>
      {copy
        ? <Button small icon="ui:save" disabled={busy} data-testid={`copy-${slot}`} onClick={() => void duplicate()}>Kopie ablegen</Button>
        : <Button small icon="ui:import" onClick={onImport}>Einspielen</Button>}
    </div>
  );
}
