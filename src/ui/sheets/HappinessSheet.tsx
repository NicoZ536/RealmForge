import { happinessBreakdown, happinessTarget } from '../../game/systems/population';
import { useGame } from '../../store';
import { Icon, Row, Section, Sheet } from '../kit';
import { FestivalPanel } from '../population/FestivalPanel';
import { factors, mood, moodEffects } from '../population/insight';
import { LeverList } from '../population/LeverList';
import { topLevers } from '../population/levers';
import { MoodBar } from '../population/MoodBar';
import { MoodChart } from '../population/MoodChart';
import { MoodFactors } from '../population/MoodFactors';
import type { SheetProps } from '../shell/SheetHost';

/** Zufriedenheit im Einzelnen: Verlauf und Ziel, alle Faktoren mit Hebeln, Folgen und Volksfest. */
export function HappinessSheet({ onClose }: SheetProps<'happiness'>) {
  const state = useGame();
  const { happiness } = state.population;
  const parts = happinessBreakdown(state);
  const target = happinessTarget(state);
  const face = mood(happiness);
  const levers = topLevers(state, factors(state, parts), 3);
  const trend = Math.round(target) - Math.round(happiness);
  return (
    <Sheet title={`Zufriedenheit ${Math.round(happiness)}`} lead={<Icon name={face.icon} size={48} />} onClose={onClose}
      sub={`${face.name}, ${trend === 0 ? 'bleibt stabil' : `${trend > 0 ? 'steigt' : 'fällt'} bald auf ${Math.round(target)}`}`}>
      <MoodBar value={happiness} target={target} />
      <MoodChart now={state.time} value={happiness} target={target} />
      {levers.length > 0 && <Section title="Lohnt sich jetzt" icon="ui:up"><LeverList levers={levers} /></Section>}
      <Section title="Was das Volk bewegt" icon="ui:population"><MoodFactors state={state} parts={parts} target={target} /></Section>
      <Section title="Das bewirkt die Stimmung" icon="ui:happiness">
        {moodEffects(happiness).map((e) => <Row key={e.label} icon={e.icon} label={e.label} value={e.value} tone={e.tone} />)}
      </Section>
      <Section title="Volksfest" icon="res:ale"><FestivalPanel state={state} /></Section>
    </Sheet>
  );
}
