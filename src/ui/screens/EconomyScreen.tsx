import { analyse } from '../economy/insight';
import { FinanceTab } from '../economy/FinanceTab';
import { OverviewTab } from '../economy/OverviewTab';
import { ProductionTab } from '../economy/ProductionTab';
import { StorageTab } from '../economy/StorageTab';
import { TradeTab } from '../economy/TradeTab';
import css from '../economy/economy.module.css';
import { setTab, useGame, useUi } from '../../store';
import { Screen, Tabs } from '../kit';

/** Reiter des Bildschirms; `production` und `market` werden über ROUTES angesprungen. */
const TABS = ['overview', 'storage', 'production', 'market', 'finance'] as const;
type Tab = (typeof TABS)[number];

export function EconomyScreen() {
  const state = useGame();
  const saved = useUi((s) => s.tabs.economy);
  // Ein erneuter Sprung in denselben Reiter (z. B. zu einem anderen Betrieb) soll ankommen.
  const params = useUi((s) => s.params);
  const tab = TABS.find((t) => t === saved) ?? 'overview';
  const insight = analyse(state);
  const key = `${tab}:${JSON.stringify(params)}`;
  return (
    <Screen title="Wirtschaft" bodyKey={key} tabs={(
      <div className={css.tabs}>
        <Tabs<Tab> value={tab} onChange={(t) => setTab('economy', t)} items={[
          { id: 'overview', label: 'Übersicht' }, { id: 'storage', label: 'Lager' }, { id: 'production', label: 'Betriebe' }, { id: 'market', label: 'Handel' }, { id: 'finance', label: 'Finanzen' },
        ]} />
      </div>
    )}>
      <div className={css.page}>
        {tab === 'overview' && <OverviewTab state={state} insight={insight} />}
        {tab === 'storage' && <StorageTab state={state} insight={insight} />}
        {tab === 'production' && <ProductionTab state={state} insight={insight} />}
        {tab === 'market' && <TradeTab state={state} rates={insight.rates} />}
        {tab === 'finance' && <FinanceTab state={state} insight={insight} />}
      </div>
    </Screen>
  );
}
