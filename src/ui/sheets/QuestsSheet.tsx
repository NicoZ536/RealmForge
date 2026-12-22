import { useRef, useState } from 'react';
import { act, toast, useGame } from '../../store';
import { Button, Icon, Sheet, Tabs, type TabItem } from '../kit';
import { useCelebration } from '../quests/Celebration';
import { NoticeBoard } from '../quests/NoticeBoard';
import { QuestBook, type Claim } from '../quests/QuestBook';
import { acceptLoss } from '../quests/QuestParts';
import { TrophyHall } from '../quests/TrophyHall';
import { claimAll, readyCounts } from '../quests/logic';
import s from '../quests/quests.module.css';
import type { SheetProps } from '../shell/SheetHost';

type Tab = NonNullable<SheetProps<'quests'>['tab']>;

export function QuestsSheet({ tab: initial, onClose }: SheetProps<'quests'>) {
  const state = useGame();
  const [tab, setTab] = useState<Tab>(initial ?? 'active');
  const page = useRef<HTMLDivElement>(null);
  const { layer, celebrate } = useCelebration();
  const ready = readyCounts(state);

  const claim: Claim = (from, reward, run) => {
    const rect = from.getBoundingClientRect();
    void acceptLoss(state, reward).then((yes) => {
      if (!yes) return;
      const result = act(run);
      if (result.ok) celebrate(rect, { stamp: 'Erfüllt', reward: result.value });
    });
  };
  const collect = (from: Element) => {
    const rect = from.getBoundingClientRect();
    const result = act(claimAll, { sound: 'coins' });
    if (!result.ok) return;
    const { count, skipped, reward } = result.value;
    celebrate(rect, { stamp: `${count} × erfüllt`, reward, bursts: ['coins', 'confetti', 'coins'] });
    if (skipped > 0) toast(skipped === 1 ? 'Eine Belohnung wartet noch: Das Lager ist zu voll' : `${skipped} Belohnungen warten noch: Das Lager ist zu voll`, { icon: 'ui:storage' });
  };

  const change = (next: Tab) => {
    setTab(next);
    page.current?.closest('.k-sheet__body')?.scrollTo(0, 0);
  };
  const items: TabItem<Tab>[] = [
    { id: 'active', label: 'Aufgaben', badge: ready.active },
    { id: 'daily', label: 'Tag', badge: ready.daily },
    { id: 'weekly', label: 'Woche', badge: ready.weekly },
    { id: 'achievements', label: 'Erfolge', badge: ready.achievements },
  ];
  return (
    <Sheet title="Aufgaben" lead={<Icon name="ui:quest" size={48} />} onClose={onClose}
      sub={ready.total === 0 ? 'Was dein Volk von dir erwartet' : ready.total === 1 ? 'Eine Belohnung liegt bereit' : `${ready.total} Belohnungen liegen bereit`}
      footer={ready.fitting >= 2 ? <Button variant="gold" block icon="ui:gift" onClick={(e) => collect(e.currentTarget)}>Alles einsammeln ({ready.fitting})</Button> : undefined}>
      <div className={s.tabs}><Tabs items={items} value={tab} onChange={change} /></div>
      <div ref={page} className={s.page} key={tab} role="tabpanel">
        {tab === 'active' && <QuestBook state={state} onClaim={claim} />}
        {(tab === 'daily' || tab === 'weekly') && <NoticeBoard state={state} kind={tab} onClaim={claim} />}
        {tab === 'achievements' && <TrophyHall state={state} celebrate={celebrate} />}
      </div>
      {layer}
    </Sheet>
  );
}
