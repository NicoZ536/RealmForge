import { Component, lazy, Suspense, useEffect, useLayoutEffect, type ErrorInfo, type ReactNode } from 'react';
import { audio, session, useSession, useSettings } from '../store';
import { Button, followMotion, Icon, ProgressBar } from './kit';
import { MainMenu } from './menu/MainMenu';
import { Toasts } from './shell/Toasts';

// Eigenes Paket: Das Menü steht sofort, das Spiel lädt währenddessen nach.
const shell = import('./shell/GameShell');
shell.catch(() => undefined);
const GameShell = lazy(() => shell.then((m) => ({ default: m.GameShell })));

/** Fängt Darstellungsfehler ab, damit ein einzelner Fehler nie das Spiel beendet. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Darstellungsfehler', error, info.componentStack);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="k-screen">
        <div className="k-empty" style={{ margin: 'auto' }}>
          <Icon name="ui:warning" size={48} />
          <h2>Da ist etwas schiefgelaufen</h2>
          <p>Dein Spielstand ist gesichert. Lade die Ansicht neu, um weiterzuspielen.</p>
          <Button variant="primary" onClick={() => void session.saveNow().finally(() => location.reload())}>Neu laden</Button>
        </div>
      </div>
    );
  }
}

function Loading() {
  const catchUp = useSession((s) => s.catchUp);
  return (
    <div className="k-screen" style={{ background: 'var(--night)', color: 'var(--paper)' }}>
      <div className="k-empty" style={{ margin: 'auto', color: 'inherit' }}>
        <Icon name="building:castle" size={96} />
        <p>{catchUp ? 'Dein Reich hat weitergearbeitet …' : 'Realmforge wird geladen …'}</p>
        {catchUp && <div style={{ width: 220 }}><ProgressBar value={catchUp.progress} tone="gold" /></div>}
      </div>
    </div>
  );
}

export function App() {
  const phase = useSession((s) => s.phase);
  const reducedMotion = useSettings((s) => s.reducedMotion);
  // Vor den Effekten der Kinder, damit deren Zeichenflächen den Wunsch schon beim ersten Bild kennen.
  useLayoutEffect(() => followMotion(reducedMotion), [reducedMotion]);
  useEffect(() => {
    if (phase === 'menu') audio.setScene({ mode: 'menu', age: 0, night: 0, population: 0 });
  }, [phase]);

  return (
    <>
      <div className="stage" data-phase={phase}>
        <Guard key={phase}>
          {phase === 'playing' ? <Suspense fallback={<Loading />}><GameShell /></Suspense> : phase === 'menu' ? <MainMenu /> : <Loading />}
          <Toasts />
        </Guard>
      </div>
      <div className="rotate-notice" role="alert">
        <Icon name="ui:rotate" size={72} />
        <h2>Bitte dreh dein iPhone</h2>
        <p>Realmforge wird im Hochformat gespielt.</p>
      </div>
    </>
  );
}
