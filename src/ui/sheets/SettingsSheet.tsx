import { useState, type ReactNode } from 'react';
import { version } from '../../../package.json';
import { audio, confirm, openSheet, session, toast, updateApp, updateSettings, usePwa, useSession, useSettings } from '../../store';
import { Button, Icon, IconButton, Section, Sheet, Slider, systemCalm, Toggle } from '../kit';
import { HELP } from '../menu/help';
import { saveAndTell } from '../menu/save';
import { ago } from '../menu/text';
import styles from '../menu/settings.module.css';
import type { SheetProps } from '../shell/SheetHost';

type Volume = 'music' | 'sfx' | 'ambience';
const VOLUMES: readonly { key: Volume; label: string; icon: string }[] = [
  { key: 'music', label: 'Musik', icon: 'ui:music' },
  { key: 'sfx', label: 'Geräusche', icon: 'ui:sound' },
  { key: 'ambience', label: 'Umgebung', icon: 'nav:map' },
];
const AUDIBLE: Record<Volume, number> = { music: 0.6, sfx: 0.8, ambience: 0.6 };
/** Lautstärken vor dem Stummschalten. */
let remembered: Record<Volume, number> | null = null;

export function SettingsSheet({ onClose }: SheetProps<'settings'>) {
  const [help, setHelp] = useState(false);
  if (help) {
    return (
      <Sheet key="help" title="Spielhilfe" lead={<IconButton icon="ui:arrow-left" label="Zurück zu den Einstellungen" onClick={() => setHelp(false)} />} onClose={onClose}>
        {HELP.map((topic, i) => (
          <details key={topic.id} className={styles.topic} open={i === 0} name="hilfe">
            <summary><Icon name={topic.icon} size={32} />{topic.title}<Icon name="ui:plus" size={20} className={styles.closed!} /><Icon name="ui:minus" size={20} className={styles.opened!} /></summary>
            <ul>{topic.lines.map((line) => <li key={line}>{line}</li>)}</ul>
          </details>
        ))}
      </Sheet>
    );
  }
  return (
    <Sheet title="Einstellungen" onClose={onClose}>
      <GameSection />
      <SoundSection />
      <ViewSection />
      <Section title="Hilfe" icon="ui:info" />
      <Button block icon="nav:research" data-testid="open-help" onClick={() => setHelp(true)}>So funktioniert das Spiel</Button>
      <VersionLine />
    </Sheet>
  );
}

function GameSection() {
  const playing = useSession((s) => s.phase === 'playing');
  const savedAt = useSession((s) => s.lastSavedAt);
  const status = useSession((s) => s.saveStatus);
  const error = useSession((s) => s.saveError);
  const persistent = useSession((s) => s.persistent);
  if (!playing) return <Button block icon="ui:save" onClick={() => openSheet('saves', {})}>Spielstände</Button>;

  const leave = async (): Promise<void> => {
    // Verlassen verwirft den laufenden Stand: ohne geglückte Sicherung nur auf ausdrücklichen Wunsch.
    if (!(await session.saveNow()) && !(await confirm({
      title: 'Ohne Sichern verlassen?', icon: 'ui:warning', danger: true, confirm: 'Trotzdem verlassen',
      text: 'Dein Reich ließ sich gerade nicht speichern. Alles seit der letzten Sicherung ginge verloren.',
    }))) return;
    await session.exitToMenu();
  };
  return (
    <>
      <p className={styles.saved} data-error={error !== null} role="status">
        <Icon name={error || !persistent ? 'ui:warning' : 'ui:check'} size={20} />
        {error ?? (status === 'saving' ? 'Wird gesichert …' : savedAt ? `Gesichert ${ago(savedAt)}` : 'Sichert sich von selbst')}
      </p>
      {!persistent && <p className={styles.fleeting}><Icon name="ui:warning" size={24} /><span>Dieser Browser behält nichts: Der Spielstand hält nur, bis du die Seite schließt. Unter „Spielstände“ kannst du ihn exportieren.</span></p>}
      <div className={styles.grid}>
        <Button variant="primary" icon="ui:save" disabled={status === 'saving'} data-testid="settings-save" onClick={() => void saveAndTell()}>Speichern</Button>
        <Button icon="ui:scroll" onClick={() => openSheet('saves', {})}>Spielstände</Button>
      </div>
      <Button block icon="ui:home" data-testid="exit-to-menu" onClick={() => void leave()}>Zum Hauptmenü</Button>
    </>
  );
}

function SoundSection() {
  const values = useSettings();
  const muted = VOLUMES.every(({ key }) => values[key] === 0);
  const setMuted = (mute: boolean): void => {
    if (mute) {
      remembered = { music: values.music, sfx: values.sfx, ambience: values.ambience };
      updateSettings({ music: 0, sfx: 0, ambience: 0 });
    } else {
      updateSettings(remembered ?? AUDIBLE);
      remembered = null;
      audio.play('tap');
    }
  };
  return (
    <>
      <Section title="Ton" icon="ui:sound" />
      <Switch label="Ton an" checked={!muted} onChange={(on) => setMuted(!on)} testId="sound-toggle" />
      {VOLUMES.map(({ key, label, icon }) => (
        <div key={key} className={styles.volume}>
          <Icon name={icon} size={24} />
          <span>{label}</span>
          {/* Beim Loslassen eine Hörprobe in der gewählten Lautstärke. */}
          <span onPointerUp={() => { if (key === 'sfx') audio.play('coins'); }}>
            <Slider label={`Lautstärke ${label}`} value={values[key]} onChange={(v) => updateSettings({ [key]: v })} />
          </span>
          <output>{Math.round(values[key] * 100)}</output>
        </div>
      ))}
      {audio.hapticsSupported && (
        <Switch icon="ui:haptics" label="Vibration" checked={values.haptics} onChange={(haptics) => { updateSettings({ haptics }); if (haptics) audio.haptic('success'); }} />
      )}
    </>
  );
}

function ViewSection() {
  const { reducedMotion, dayNight, showGrid, numberFormat } = useSettings();
  return (
    <>
      <Section title="Darstellung" icon="ui:search" />
      <Switch label="Tag und Nacht" hint="Über deinem Reich wechseln die Tageszeiten." checked={dayNight} onChange={(v) => updateSettings({ dayNight: v })} testId="day-night" />
      <Switch label="Bauraster immer zeigen" hint="Beim Bauen ist es ohnehin zu sehen." checked={showGrid} onChange={(v) => updateSettings({ showGrid: v })} testId="show-grid" />
      <Switch label="Weniger Bewegung" hint={systemCalm() ? 'Dein Gerät wünscht es bereits so, daher gilt es immer.' : 'Beruhigt Animationen und Übergänge.'} checked={reducedMotion} onChange={(v) => updateSettings({ reducedMotion: v })} testId="reduced-motion" />
      <Switch label="Zahlen ausschreiben" hint={numberFormat === 'full' ? 'Zum Beispiel 48.250' : 'Zum Beispiel 48.250 statt 48,2K'} checked={numberFormat === 'full'}
        onChange={(v) => updateSettings({ numberFormat: v ? 'full' : 'short' })} testId="number-format" />
    </>
  );
}

function Switch({ label, hint, icon, checked, onChange, testId }: { label: string; hint?: ReactNode; icon?: string; checked: boolean; onChange: (next: boolean) => void; testId?: string }) {
  return (
    <div className={styles.switch} data-testid={testId}>
      {icon && <Icon name={icon} size={24} />}
      <span className={styles.label}>{label}{hint && <small>{hint}</small>}</span>
      <Toggle label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

function VersionLine() {
  const { updateReady, offlineReady } = usePwa();
  const [busy, setBusy] = useState(false);
  const update = async (): Promise<void> => {
    setBusy(true);
    if (!(await updateApp())) toast('Die neue Version ließ sich nicht starten, weil das Sichern misslang', { tone: 'bad', icon: 'ui:warning', sound: 'error' });
    setBusy(false);
  };
  return (
    <div className={styles.version}>
      {updateReady && <Button block variant="gold" icon="ui:sparkle" disabled={busy} sub="Sichert dein Reich und startet neu" onClick={() => void update()}>Neue Version laden</Button>}
      <p>Realmforge {version}{offlineReady ? ' · ohne Internet spielbar' : ''}</p>
    </div>
  );
}
