import { useEffect, useState } from 'react';
import { confirm, isStandalone, loadFlag, openSheet, saveFlag, session, shouldSuggestInstall, toast, updateApp, useDialog, usePwa, useSession, useUi } from '../../store';
import type { ActionResult } from '../../game/types';
import { DialogHost } from '../shell/DialogHost';
import { SheetHost } from '../shell/SheetHost';
import { Button, Dialog, Icon, IconButton } from '../kit';
import { NewGame } from './NewGame';
import { ago, ageIcon, latestSlot, slotLine } from './text';
import { Logo } from './title/Logo';
import { TitleScene } from './title/TitleScene';
import styles from './menu.module.css';

const report = (result: ActionResult<unknown>): void => {
  if (!result.ok) toast(result.error, { tone: 'bad', icon: 'ui:warning', sound: 'error' });
};

/** Holt das Spielrecht vom anderen Tab und setzt gleich dort fort, wo dieser aufgehört hat. */
async function takeOver(): Promise<void> {
  if (!(await session.takeOver())) report({ ok: false, error: 'Der andere Tab gibt dein Reich nicht frei. Schließe ihn bitte.' });
  else if (session.getState().slots.length > 0) await session.continueLast();
}

export function MainMenu() {
  const slots = useSession((s) => s.slots);
  const blocked = useSession((s) => s.blocked);
  const stuck = useSession((s) => s.stuck);
  const loadError = useSession((s) => s.loadError);
  const [creating, setCreating] = useState(false);
  const covered = useUi((s) => s.sheets.length > 0) || creating;
  const asking = useDialog() !== null;
  const latest = latestSlot(slots);

  return (
    <div className={styles.menu} data-testid="main-menu">
      <TitleScene />
      <div className={styles.top}><Logo /></div>
      <div className={styles.bottom} aria-hidden={covered || undefined}>
        <Notices />
        {latest && (
          <button type="button" className={`k-btn k-btn--gold ${styles.resume}`} data-testid="continue" onClick={() => void session.continueLast()}>
            <Icon name={ageIcon(latest.age)} size={48} />
            <span className={styles.text}>
              <span className={styles.big}>Fortsetzen</span>
              <span className={styles.name}>{latest.kingdomName}</span>
              <span className={styles.info}>{slotLine(latest)} · {ago(latest.savedAt)}</span>
            </span>
            <Icon name="ui:arrow-right" size={24} />
          </button>
        )}
        <Button variant={latest ? 'wood' : 'gold'} block icon="ui:crown" className={latest ? styles.second : styles.first} data-testid="new-game" onClick={() => setCreating(true)}>Neues Spiel</Button>
        <div className={styles.pair}>
          <Button variant="wood" icon="ui:save" data-testid="open-saves" onClick={() => openSheet('saves', {})}>Spielstände</Button>
          <Button variant="wood" icon="ui:gear" data-testid="open-settings" onClick={() => openSheet('settings', {})}>Einstellungen</Button>
        </div>
      </div>
      {creating && <NewGame onClose={() => setCreating(false)} />}
      <SheetHost only={['saves', 'settings']} />
      {loadError && !blocked && !asking && <LoadError error={loadError} />}
      {blocked && (
        <Dialog title="Bereits geöffnet" footer={<Button variant="primary" onClick={() => void takeOver()}>Hier weiterspielen</Button>}>
          <p className={styles.center}>Realmforge läuft in einem anderen Tab. Damit kein Fortschritt verloren geht, ist dieses Fenster angehalten.</p>
        </Dialog>
      )}
      {stuck && <StorageStuck />}
      <DialogHost />
    </div>
  );
}

/** Der Gerätespeicher antwortet nicht (Safari bleibt dabei gelegentlich hängen): beruhigen statt leere Plätze zeigen. */
function StorageStuck() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const retry = async (): Promise<void> => {
    setBusy(true);
    if (await session.retryStorage()) return;
    setBusy(false);
    setFailed(true);
  };
  return (
    <Dialog title="Speicher antwortet nicht" footer={<>
      {failed
        ? <Button variant="primary" block className={styles.wide} onClick={() => location.reload()}>Neu laden</Button>
        : <Button variant="primary" block className={styles.wide} disabled={busy} data-testid="retry-storage" onClick={() => void retry()}>{busy ? 'Einen Moment …' : 'Erneut versuchen'}</Button>}
      <Button block className={styles.wide} disabled={busy} data-testid="play-unsaved" onClick={() => void session.playWithoutStorage()}>Ohne Speichern spielen</Button>
    </>}>
      <div className={styles.symbol}><Icon name="ui:warning" size={48} /></div>
      <p className={styles.center}><b>Deine Reiche sind nicht gelöscht.</b> Der Speicher deines Geräts reagiert nur gerade nicht, deshalb lassen sie sich im Moment nicht laden.</p>
      {failed && <p className={styles.center} role="status">Es klappt noch nicht. Lade neu, oder schließe Realmforge ganz und öffne es erneut.</p>}
    </Dialog>
  );
}

/** Höchstens ein Hinweis zugleich, der wichtigste zuerst. */
function Notices() {
  const persistent = useSession((s) => s.persistent);
  const hasSlots = useSession((s) => s.slots.length > 0);
  const { updateReady } = usePwa();
  const [install, setInstall] = useState(false);
  useEffect(() => {
    if (!shouldSuggestInstall() || isStandalone()) return undefined;
    let alive = true;
    loadFlag('installHint').then((seen) => { if (alive) setInstall(!seen); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  if (!persistent) {
    return (
      <div className={styles.notice} role="status">
        <Icon name="ui:warning" size={24} />
        <p><b>Hier wird nichts dauerhaft gespeichert.</b> Dein Reich geht beim Schließen verloren, zum Beispiel im privaten Modus. Exportiere es unter „Spielstände“.</p>
      </div>
    );
  }
  if (updateReady) {
    return (
      <div className={styles.notice} role="status">
        <Icon name="ui:sparkle" size={24} />
        <p>Eine neue Version liegt bereit.</p>
        <Button small variant="primary" onClick={() => void updateApp()}>Laden</Button>
      </div>
    );
  }
  if (install) {
    return (
      <div className={styles.notice} role="status" data-testid="install-hint">
        <Icon name="ui:export" size={24} />
        <p><b>Als App spielen:</b> Tippe auf „Teilen“ und dann „Zum Home-Bildschirm“. In Safari kann dein Reich nach einer Woche ohne Besuch gelöscht werden.{hasSlots && ' Exportiere vorher deinen Spielstand, die App hat einen eigenen Speicher.'}</p>
        <IconButton icon="ui:close" label="Hinweis schließen" onClick={() => { setInstall(false); saveFlag('installHint', true).catch(() => undefined); }} />
      </div>
    );
  }
  return null;
}

/** Ein Spielstand ließ sich nicht laden: erklären und den sichersten Ausweg zuerst anbieten. */
function LoadError({ error }: { error: NonNullable<ReturnType<typeof session.getState>['loadError']> }) {
  const [busy, setBusy] = useState(false);
  const { slot, code, message, backup } = error;
  const damaged = code === 'corrupt';
  const run = async (work: () => Promise<ActionResult<unknown>>): Promise<void> => {
    setBusy(true);
    report(await work());
    setBusy(false);
  };
  const remove = async (): Promise<void> => {
    if (await confirm({ title: `Platz ${slot} leeren?`, text: 'Der beschädigte Spielstand und alle seine Sicherungen werden endgültig gelöscht.', confirm: 'Löschen', danger: true, icon: 'ui:trash' })) {
      await run(() => session.deleteSlot(slot));
    }
  };
  return (
    <Dialog title={damaged ? 'Spielstand beschädigt' : 'Laden nicht möglich'} onClose={session.dismissLoadError}
      footer={<>
        {backup && <Button variant="primary" block icon="ui:save" className={styles.wide} disabled={busy} data-testid="restore-backup" onClick={() => void run(() => session.restoreBackup(backup))}>Sicherung laden</Button>}
        {code === 'unavailable' && <Button variant="primary" disabled={busy} onClick={() => void run(() => session.loadGame(slot))}>Erneut versuchen</Button>}
        {damaged && <Button variant="danger" icon="ui:trash" disabled={busy} onClick={() => void remove()}>Löschen</Button>}
        <Button onClick={session.dismissLoadError}>Zurück</Button>
      </>}>
      <div className={styles.symbol}><Icon name="ui:warning" size={48} /></div>
      <p className={styles.center}>{damaged ? `Der Stand auf Platz ${slot} lässt sich nicht mehr lesen.${backup ? ' Zum Glück gibt es eine Sicherung.' : ''}` : `Platz ${slot}: ${message}`}</p>
      {backup ? (
        <div className={`k-card k-card--good ${styles.found}`}>
          <Icon name={ageIcon(backup.meta.age)} size={48} />
          <span className={styles.text}>
            <b>{backup.meta.kingdomName}</b>
            <small>{slotLine(backup.meta)}</small>
            <small>Gesichert: {ago(backup.createdAt)}</small>
          </span>
        </div>
      ) : damaged && <p className={`k-muted ${styles.center}`}>Leider gibt es keine brauchbare Sicherung. Hast du den Stand exportiert, kannst du ihn unter „Spielstände“ einspielen.</p>}
    </Dialog>
  );
}
