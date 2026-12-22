import { derived } from '../../game/engine/derived';
import { freeCitizens } from '../../game/systems/population';
import { setTab, useGame, useUi } from '../../store';
import { short } from '../../utils/format';
import { Pill, Screen, Tabs, type TabItem } from '../kit';
import { OverviewTab } from '../population/OverviewTab';
import { ProfessionsTab } from '../population/ProfessionsTab';
import { WorkersTab } from '../population/WorkersTab';

type Tab = 'overview' | 'workers' | 'professions';

/** Reiter: overview (Standard), workers (Ziel der Hinführung „workers“), professions. */
export function PopulationScreen() {
  const state = useGame();
  const stored = useUi((s) => s.tabs.population);
  const tab: Tab = stored === 'workers' || stored === 'professions' ? stored : 'overview';
  const free = freeCitizens(state);
  // Hinweis nur, wenn wirklich jemand etwas tun könnte und keine Vögte zuständig sind.
  const waiting = state.population.autoAssign ? 0 : Math.min(free, derived(state).slots - derived(state).assigned);
  // Die Zahlenmarke des Reiters liegt über der rechten Ecke: Leerraum hält die Beschriftung frei.
  const items: TabItem<Tab>[] = [
    { id: 'overview', label: 'Übersicht', icon: 'ui:population' },
    { id: 'workers', label: waiting > 0 ? 'Arbeiter\u2002\u2002' : 'Arbeiter', icon: 'ui:hammer', badge: waiting },
    { id: 'professions', label: 'Berufe', icon: 'ui:crown' },
  ];
  return (
    <Screen title="Bevölkerung" bodyKey={tab} aside={<Pill tone={free > 0 ? 'gold' : 'dark'} icon="ui:population">{free > 0 ? `${short(free)} frei` : 'Alle in Arbeit'}</Pill>}
      tabs={<Tabs items={items} value={tab} onChange={(id) => setTab('population', id)} />}>
      {tab === 'overview' && <OverviewTab state={state} />}
      {tab === 'workers' && <WorkersTab state={state} />}
      {tab === 'professions' && <ProfessionsTab state={state} />}
    </Screen>
  );
}
