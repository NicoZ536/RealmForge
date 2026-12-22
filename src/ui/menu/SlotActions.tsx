import { useEffect, useState } from 'react';
import type { ActionResult } from '../../game/types';
import { confirm, copyText, session, shareExport, toast, useSession, type BackupInfo, type ExportFile, type SlotId, type SlotMeta } from '../../store';
import { Button, Icon } from '../kit';
import { ago, ageName, BACKUP_NAMES } from './text';
import styles from './saves.module.css';

const failed = (error: string): void => toast(error, { tone: 'bad', icon: 'ui:warning', sound: 'error' });
type Panel = 'export' | 'backups' | null;

/** Alles, was sich mit einem belegten Platz tun lässt. */
export function SlotActions({ meta }: { meta: SlotMeta }) {
  const { slot } = meta;
  const current = useSession((s) => s.phase === 'playing' && s.slot === slot);
  const playing = useSession((s) => s.phase === 'playing');
  const saving = useSession((s) => s.saveStatus === 'saving');
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<ActionResult<unknown>>): Promise<boolean> => {
    setBusy(true);
    const result = await work();
    setBusy(false);
    // Ladefehler erklärt schon der Dialog des Hauptmenüs.
    if (!result.ok && !(session.getState().phase === 'menu' && session.getState().loadError)) failed(result.error);
    return result.ok;
  };
  const save = async (): Promise<void> => {
    if (await session.saveNow()) toast('Dein Reich ist gesichert', { tone: 'good', icon: 'ui:save', sound: 'place' });
    else failed(session.getState().saveError ?? 'Das Sichern ist nicht gelungen');
  };
  const load = async (): Promise<void> => {
    if (playing && !(await confirm({ title: `„${meta.kingdomName}“ laden?`, text: 'Dein laufendes Reich wird vorher gesichert.', confirm: 'Laden', icon: 'ui:save' }))) return;
    await run(() => session.loadGame(slot));
  };
  const remove = async (): Promise<void> => {
    if (!(await confirm({
      title: `„${meta.kingdomName}“ löschen?`, icon: 'ui:trash', danger: true, confirm: 'Endgültig löschen',
      text: `Der Spielstand auf Platz ${slot} und alle seine Sicherungen gehen verloren.${current ? ' Das laufende Spiel endet.' : ''} Das lässt sich nicht rückgängig machen.`,
    }))) return;
    if (await run(() => session.deleteSlot(slot))) toast(`Platz ${slot} ist wieder frei`, { icon: 'ui:trash' });
  };
  const toggle = (next: Exclude<Panel, null>): void => setPanel(panel === next ? null : next);

  return (
    <div className={styles.actions}>
      {current
        ? <Button block variant="primary" icon="ui:save" disabled={saving} data-testid="save-now" onClick={() => void save()}>Jetzt speichern</Button>
        : <Button block variant="primary" icon="ui:play" disabled={busy} data-testid={`load-${slot}`} onClick={() => void load()}>Weiterspielen</Button>}
      <div className={styles.three}>
        <Button small aria-expanded={panel === 'export'} data-pressed={panel === 'export'} data-testid={`export-${slot}`} onClick={() => toggle('export')}><Icon name="ui:export" size={24} />Export</Button>
        <Button small aria-expanded={panel === 'backups'} data-pressed={panel === 'backups'} data-testid={`backups-${slot}`} onClick={() => toggle('backups')}><Icon name="ui:time" size={24} />Sicherungen</Button>
        <Button small disabled={busy} data-testid={`delete-${slot}`} onClick={() => void remove()}><Icon name="ui:trash" size={24} />Löschen</Button>
      </div>
      {panel === 'export' && <ExportPanel slot={slot} />}
      {panel === 'backups' && <Backups slot={slot} playing={current} />}
    </div>
  );
}

function ExportPanel({ slot }: { slot: SlotId }) {
  // Vorab verpacken: Das Teilen-Menü öffnet sich auf iOS nur unmittelbar nach dem Tippen.
  const [result, setResult] = useState<ActionResult<ExportFile> | null>(null);
  useEffect(() => {
    let alive = true;
    void session.exportSave(slot).then((r) => { if (alive) setResult(r); });
    return () => { alive = false; };
  }, [slot]);
  if (!result) return <p className={styles.lead}>Dein Reich wird verpackt …</p>;
  if (!result.ok) return <p className="k-block-reason" role="alert">{result.error}</p>;
  const { value } = result;
  const share = async (): Promise<void> => {
    try {
      if ((await shareExport(value)) === 'downloaded') toast(`Gespeichert als ${value.fileName}`, { tone: 'good', icon: 'ui:export' });
    } catch {
      failed('Das Teilen ist nicht gelungen. Kopiere stattdessen den Text.');
    }
  };
  const copy = async (): Promise<void> => {
    if (await copyText(value.text)) toast('Der Spielstand liegt in der Zwischenablage', { tone: 'good', icon: 'ui:check' });
    else failed('Das Kopieren hat dein Browser nicht erlaubt');
  };
  return (
    <div className={styles.inset}>
      <p>Bewahre dein Reich außerhalb des Browsers auf oder nimm es auf ein anderes Gerät mit.</p>
      <p className={styles.file}><Icon name="ui:scroll" size={24} />{value.fileName}</p>
      <div className={styles.two}>
        <Button variant="gold" icon="ui:export" data-testid="export-share" onClick={() => void share()}>Datei teilen</Button>
        <Button icon="ui:scroll" data-testid="export-copy" onClick={() => void copy()}>Kopieren</Button>
      </div>
    </div>
  );
}

function Backups({ slot, playing }: { slot: SlotId; playing: boolean }) {
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const savedAt = useSession((s) => s.lastSavedAt);
  useEffect(() => {
    let alive = true;
    void session.listBackups(slot).then((found) => { if (alive) setList(found); });
    return () => { alive = false; };
  }, [slot, savedAt]);
  const restore = async (backup: BackupInfo): Promise<void> => {
    if (!(await confirm({
      title: 'Sicherung laden?', icon: 'ui:time', confirm: 'Laden', danger: playing,
      text: `„${backup.meta.kingdomName}“ kehrt auf den Stand von Level ${backup.meta.level} zurück (${ago(backup.createdAt)}). Der jetzige Stand wird vorher selbst als Sicherung abgelegt.`,
    }))) return;
    setBusy(true);
    const result = await session.restoreBackup(backup);
    setBusy(false);
    if (!result.ok) failed(result.error);
  };
  if (!list) return <p className={styles.lead}>Sicherungen werden gesucht …</p>;
  if (list.length === 0) return <div className={styles.inset}><p>Noch keine Sicherungen. Beim Spielen entsteht etwa alle zehn Minuten eine, die letzten drei bleiben erhalten.</p></div>;
  return (
    <ul className={styles.inset}>
      {list.map((b) => (
        <li key={b.id} className={styles.backup}>
          <span className={styles.text}>
            <b>{ago(b.createdAt)}</b>
            <span className="k-hint">{ageName(b.meta.age)} · Level {b.meta.level} · {BACKUP_NAMES[b.reason]}</span>
          </span>
          <Button small disabled={busy} data-testid="restore" aria-label={`Sicherung ${ago(b.createdAt)} laden`} onClick={() => void restore(b)}>Laden</Button>
        </li>
      ))}
    </ul>
  );
}
