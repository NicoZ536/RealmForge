import { KINGDOM_IDS } from '../../game/data/kingdoms';
import { armyPower } from '../../game/systems/military';
import { openScreen, useGame, useUi } from '../../store';
import { long } from '../../utils/format';
import { Pill, Screen, Tabs } from '../kit';
import { DiplomacyTab } from '../map/DiplomacyTab';
import { MilitaryTab } from '../map/MilitaryTab';
import { RegionsTab } from '../map/RegionsTab';
import css from '../map/map.module.css';

const TITLES = { regions: 'Weltkarte', diplomacy: 'Diplomatie', military: 'Militär' } as const;
type Tab = keyof typeof TITLES;

export function MapScreen() {
  const state = useGame();
  const saved = useUi((s) => s.tabs.map);
  const tab: Tab = saved && saved in TITLES ? (saved as Tab) : 'regions';
  const unread = state.military.reports.filter((r) => !r.read).length;
  const conflicts = KINGDOM_IDS.filter((id) => state.kingdoms[id].conflict).length;
  const power = armyPower(state);
  return (
    <Screen title={TITLES[tab]} bodyKey={tab} aside={state.age >= 2 ? <Pill tone="dark" icon="ui:sword">Heeresstärke {long(power)}</Pill> : undefined}
      tabs={(
        <div className={css.tabs}><Tabs<Tab> value={tab} onChange={(id) => openScreen('map', id)} items={[
          { id: 'regions', label: 'Regionen', icon: 'nav:map' },
          { id: 'diplomacy', label: 'Diplomatie', icon: 'ui:treaty', badge: conflicts },
          { id: 'military', label: 'Militär', icon: 'ui:sword', badge: unread },
        ]} /></div>
      )}>
      {tab === 'regions' ? <RegionsTab state={state} /> : tab === 'diplomacy' ? <DiplomacyTab state={state} /> : <MilitaryTab state={state} />}
    </Screen>
  );
}
