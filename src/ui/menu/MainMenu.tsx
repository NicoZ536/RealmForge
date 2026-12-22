import { session, useSession } from '../../store';
import { Button } from '../kit';

export function MainMenu() {
  const slots = useSession((s) => s.slots);
  return (
    <div className="k-screen">
      <h1>Realmforge</h1>
      {slots.length > 0 && <Button variant="gold" onClick={() => void session.continueLast()}>Fortsetzen</Button>}
      <Button variant="primary" onClick={() => void session.newGame(1, { kingdomName: 'Eichental', rulerName: 'Alrik' })}>Neues Spiel</Button>
    </div>
  );
}
