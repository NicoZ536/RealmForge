import { useLayoutEffect, useRef, useState } from 'react';
import { PRESTIGE } from '../../game/data/balance-prestige';
import { buyablePerks, dynastyBlocker, heritageChoices, perkBlocker, prestigePreview } from '../../game/systems/prestige';
import { PERKS } from '../../game/data/prestige';
import { claimableCount } from '../../game/systems/quests';
import { closeAllSheets, confirm, openScreen, openSheet, session, toast, useGame } from '../../store';
import { ActionButton, Icon, Sheet, Tabs } from '../kit';
import { Chronicle } from '../research/Chronicle';
import { FoundDynasty, type DynastyDraft } from '../research/FoundDynasty';
import { PerkDetail, PerkGrid } from '../research/Perks';
import { successorName } from '../research/model';
import css from '../research/sheets.module.css';
import type { SheetProps } from '../shell/SheetHost';

type Tab = 'found' | 'perks' | 'chronicle';

export function PrestigeSheet({ tab: wanted, onClose }: SheetProps<'prestige'>) {
  const state = useGame();
  // Freie Punkte gehen vor, solange keine Gründung ansteht: Sonst blieben sie nach dem Neubeginn unbemerkt liegen.
  const [tab, setTab] = useState<Tab>(() => wanted ?? (buyablePerks(state) > 0 && !prestigePreview(state).available ? 'perks' : 'found'));
  const [perk, setPerk] = useState<string>(() => (PERKS.find((p) => perkBlocker(state, p.id) === null) ?? PERKS[0]!).id);
  const [draft, setDraft] = useState<DynastyDraft>(() => ({ rulerName: successorName(state.rulerName, PRESTIGE.nameLength), kingdomName: state.kingdomName, heritage: null }));
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // Jeder Reiter beginnt oben.
  useLayoutEffect(() => { top.current?.parentElement?.scrollTo?.(0, 0); }, [tab]);

  const preview = prestigePreview(state);
  const options = { rulerName: draft.rulerName, kingdomName: draft.kingdomName, heritage: draft.heritage ?? '' };
  const blocker = dynastyBlocker(state, { ...options, seed: 0 });
  const affordable = buyablePerks(state);

  const found = async () => {
    const waiting = claimableCount(state);
    const heritage = heritageChoices(state).find((h) => h.id === options.heritage);
    const yes = await confirm({
      title: 'Neue Dynastie gründen?', danger: true, icon: 'ui:legacy', confirm: 'Dynastie gründen', cancel: 'Noch nicht',
      text: `${state.kingdomName} endet: Gebäude, Bewohner, Waren, Forschung, Talente und Regionen gehen verloren. ${options.rulerName.trim()} beginnt mit ${preview.points} neuen Vermächtnispunkten und dem Erbe „${heritage?.name ?? ''}“.${
        waiting > 0 ? ` Achtung: ${waiting} ${waiting === 1 ? 'Belohnung ist' : 'Belohnungen sind'} noch nicht abgeholt.` : ''}`,
    });
    if (!yes) return;
    setBusy(true);
    const result = await session.foundDynasty(options);
    setBusy(false);
    if (!result.ok) {
      toast(result.error, { tone: 'bad', icon: 'ui:warning', sound: 'error' });
      return;
    }
    closeAllSheets();
    openScreen('kingdom');
    openSheet('prestige', { tab: 'perks' });
  };

  const footer = tab === 'found' && preview.available
    ? <ActionButton blocker={blocker} disabled={busy} variant="gold" icon="ui:legacy" onClick={() => void found()} {...(blocker === null ? { sub: `+${preview.points} Vermächtnispunkte` } : {})}>Neue Dynastie gründen</ActionButton>
    : tab === 'perks' ? <PerkDetail state={state} id={perk} /> : undefined;

  return (
    <Sheet title="Dynastie" sub={state.prestige.count > 0 ? `${state.prestige.count + 1}. Dynastie: ${state.rulerName}` : `Gründerzeit: ${state.rulerName}`} onClose={onClose} {...(footer ? { footer } : {})}
      lead={<span className={css.legacy} aria-label={`${state.prestige.points} Vermächtnispunkte`}><Icon name="ui:legacy" size={36} /><b>{state.prestige.points}</b></span>}>
      <div className={css.tabs} ref={top}>
        <Tabs<Tab> value={tab} onChange={setTab} items={[
          { id: 'found', label: 'Gründung' }, { id: 'perks', label: 'Vermächtnisse', badge: affordable }, { id: 'chronicle', label: 'Chronik' },
        ]} />
      </div>
      {tab === 'found' && <FoundDynasty state={state} preview={preview} draft={draft} onChange={setDraft} />}
      {tab === 'perks' && <PerkGrid state={state} selected={perk} onSelect={setPerk} />}
      {tab === 'chronicle' && <Chronicle state={state} />}
    </Sheet>
  );
}
