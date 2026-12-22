import { useEffect } from 'react';
import { audio, game, useGameValue, useSession, useUi, session } from '../../store';
import { Button, Dialog, ProgressBar } from '../kit';
import { duration } from '../../utils/format';
import { DAY_LENGTH, lightAt } from '../../gfx/scene/daylight';
import { EconomyScreen } from '../screens/EconomyScreen';
import { KingdomScreen } from '../screens/KingdomScreen';
import { MapScreen } from '../screens/MapScreen';
import { PopulationScreen } from '../screens/PopulationScreen';
import { ResearchScreen } from '../screens/ResearchScreen';
import { BottomNav } from './BottomNav';
import { DialogHost } from './DialogHost';
import { SheetHost } from './SheetHost';
import { TopBar } from './TopBar';

/** Spieloberfläche: Kopfleiste, Bildschirm, Navigation, Blätter und Dialoge. */
export function GameShell() {
  const screen = useUi((s) => s.screen);
  const placing = useUi((s) => s.placement !== null);
  const catchUp = useSession((s) => s.catchUp);
  const blocked = useSession((s) => s.blocked);
  const age = useGameValue((s) => s.age);
  const population = useGameValue((s) => s.population.total);
  const night = useGameValue((s) => Math.round(lightAt(s.time / DAY_LENGTH).night * 10) / 10);

  useEffect(() => {
    audio.setScene({ mode: 'game', age, night, population });
  }, [age, night, population]);

  if (!game.peek()) return null;
  return (
    <div className="shell">
      <TopBar />
      <main className="shell__main">
        <KingdomScreen active={screen === 'kingdom'} />
        {screen === 'economy' && <EconomyScreen />}
        {screen === 'population' && <PopulationScreen />}
        {screen === 'research' && <ResearchScreen />}
        {screen === 'map' && <MapScreen />}
      </main>
      {!placing && <BottomNav />}
      <SheetHost />
      <DialogHost />
      {catchUp && (
        <Dialog title="Dein Reich arbeitet weiter">
          <p style={{ textAlign: 'center' }}>{duration(catchUp.seconds)} werden nachgeholt …</p>
          <ProgressBar value={catchUp.progress} tone="gold" />
        </Dialog>
      )}
      {blocked && (
        <Dialog title="Bereits geöffnet" footer={<Button variant="primary" onClick={() => void session.takeOver()}>Hier weiterspielen</Button>}>
          <p style={{ textAlign: 'center' }}>Realmforge läuft in einem anderen Tab. Damit kein Fortschritt verloren geht, ist dieses Fenster angehalten.</p>
        </Dialog>
      )}
    </div>
  );
}
