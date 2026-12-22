import { useGame } from '../../store';
import { Empty, Section, Sheet } from '../kit';
import { RunningEffects } from '../kingdom/RunningEffects';
import { isBoon, running } from '../kingdom/running';
import type { SheetProps } from '../shell/SheetHost';

/** Alles, was Ereignisse, Feldzüge und Feste gerade auf Zeit verändern. */
export function EffectsSheet({ onClose }: SheetProps<'effects'>) {
  const state = useGame();
  const effects = running(state);
  const good = effects.filter(isBoon), bad = effects.filter((e) => !isBoon(e));
  return (
    <Sheet title="Laufende Wirkungen" sub="Folgen von Ereignissen, Feldzügen und Festen" onClose={onClose}>
      {effects.length === 0 && <Empty icon="ui:sparkle">Zurzeit wirkt nichts Besonderes auf dein Reich.</Empty>}
      {bad.length > 0 && <><Section title="Nachteile" icon="ui:warning" /><RunningEffects state={state} effects={bad} /></>}
      {good.length > 0 && <><Section title="Vorteile" icon="ui:up" /><RunningEffects state={state} effects={good} /></>}
    </Sheet>
  );
}
