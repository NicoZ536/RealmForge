import { setTab, useGame, useUi } from '../../store';
import { Screen, Tabs } from '../kit';
import { QueuePanel } from '../research/QueuePanel';
import { ResearchTree } from '../research/ResearchTree';
import { TalentTree } from '../research/TalentTree';

type Tab = 'tree' | 'talents';

export function ResearchScreen() {
  const state = useGame();
  const tab: Tab = useUi((s) => (s.tabs.research === 'talents' ? 'talents' : 'tree'));
  return (
    <Screen title="Forschung" bodyKey={tab}
      tabs={<Tabs<Tab> value={tab} onChange={(id) => setTab('research', id)} items={[
        { id: 'tree', label: 'Forschungsbaum', icon: 'nav:research' },
        { id: 'talents', label: 'Talente', icon: 'ui:star', badge: state.talentPoints },
      ]} />}>
      {tab === 'tree' ? <><QueuePanel state={state} /><ResearchTree state={state} /></> : <TalentTree state={state} />}
    </Screen>
  );
}
