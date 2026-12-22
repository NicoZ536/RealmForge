import { useState } from 'react';
import { BUILDING_CATEGORY_NAMES, BUILDING_MAP } from '../../game/data/buildings';
import { derived } from '../../game/engine/derived';
import { constructionQueue } from '../../game/systems/buildings';
import type { BuildingCategory } from '../../game/types';
import { openSheet, useGame } from '../../store';
import { Icon, Sheet, Tabs, type TabItem } from '../kit';
import { BuildCard } from '../kingdom/BuildCard';
import { advice, buildEntry, categoryEntries, openCategories } from '../kingdom/logic';
import { BuildingSprite } from '../kingdom/BuildingSprite';
import css from '../kingdom/build.module.css';
import type { SheetProps } from '../shell/SheetHost';

type Tab = BuildingCategory | 'advice';
const ICONS: Record<Tab, string> = {
  advice: 'ui:star', housing: 'ui:home', production: 'gather:stone', processing: 'tech:crafting', economy: 'ui:coins', administration: 'nav:kingdom', special: 'ui:sparkle', regional: 'nav:map', decor: 'ui:happiness',
};
/** Zuletzt gewählter Reiter: Wer mehrere Häuser baut, landet wieder dort. */
let remembered: Tab | null = null;

export function BuildSheet({ category, type, onClose }: SheetProps<'build'>) {
  const state = useGame();
  const tips = advice(state, 4);
  const categories = openCategories(state);
  const isTab = (t: string | null | undefined): t is Tab => t === 'advice' ? tips.length > 0 : categories.includes(t as BuildingCategory);
  const [chosen, setChosen] = useState<Tab | null>(() => { const wish = type ? BUILDING_MAP[type].category : category; return isTab(wish) ? wish : null; });
  const tab: Tab = isTab(chosen) ? chosen : tips.length > 0 ? 'advice' : isTab(remembered) ? remembered : 'housing';
  const slots = derived(state).builderSlots;
  const busy = constructionQueue(state).length;
  const free = Math.max(0, slots - busy);

  const items: TabItem<Tab>[] = [
    ...(tips.length > 0 ? [{ id: 'advice' as const, label: 'Empfohlen', icon: ICONS.advice }] : []),
    ...categories.map((id) => ({ id, label: BUILDING_CATEGORY_NAMES[id], icon: ICONS[id] })),
  ];
  const shown = tab === 'advice' ? null : categoryEntries(state, tab);

  return (
    <Sheet title="Bauen" onClose={onClose} lead={<Icon name="ui:hammer" size={36} />}
      sub={free > 0 ? `${free} von ${slots} ${slots === 1 ? 'Bautrupp' : 'Bautrupps'} frei` : `Alle Bautrupps beschäftigt, ${busy > slots ? `${busy - slots} in der Schlange` : 'Neues kommt in die Schlange'}`}>
      <div className={css.tabs}><Tabs items={items} value={tab} onChange={(id) => { remembered = id; setChosen(id); }} /></div>
      <div className={css.list} key={tab}>
        {tab === 'advice' && tips.map((tip) => (
          tip.upgrade === undefined
            ? <BuildCard key={tip.type} entry={buildEntry(state, BUILDING_MAP[tip.type])} reason={tip.reason} />
            : (
              <button key={tip.type} type="button" className={css.upgrade} onClick={() => openSheet('building', { uid: tip.upgrade! })}>
                <span className={css.plate}><BuildingSprite type={tip.type} level={state.buildings.find((b) => b.uid === tip.upgrade)?.level ?? 1} width={84} height={72} /></span>
                <span><b>{BUILDING_MAP[tip.type].name}</b><span>{tip.reason}</span></span>
                <Icon name="ui:arrow-right" size={24} />
              </button>
            )
        ))}
        {tab === 'advice' && <p className={css.foot}>Alle Bauten findest du in den Reitern nebenan.</p>}
        {tab === 'regional' && <p className={css.foot}>Diese Bauten entstehen in erschlossenen Regionen, nicht im Dorf.</p>}
        {shown?.entries.map((entry) => <BuildCard key={entry.def.id} entry={entry} wanted={entry.def.id === type} />)}
        {shown !== null && shown.hidden > 0 && <p className={css.foot}>{shown.hidden === 1 ? 'Ein weiterer Bau folgt' : `${shown.hidden} weitere Bauten folgen`} in späteren Zeitaltern.</p>}
      </div>
    </Sheet>
  );
}
