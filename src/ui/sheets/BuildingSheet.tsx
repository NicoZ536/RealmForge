import { BUILDING_CATEGORY_NAMES, BUILDING_MAP } from '../../game/data/buildings';
import { REGION_MAP } from '../../game/data/regions';
import { findBuilding, maxLevelOf, setPaused, upgradeBuilding, buildDuration, buildingCost, demolish, demolishRefund } from '../../game/systems/buildings';
import { entries } from '../../game/engine/resources';
import { workerSlots } from '../../game/engine/staffing';
import { RESOURCE_MAP } from '../../game/data/resources';
import type { Building, Cost, GameState, WonderId } from '../../game/types';
import { act, beginMove, confirm, goto, openScreen, openSheet, useGame } from '../../store';
import { duration, short } from '../../utils/format';
import { ActionButton, Button, CostList, Empty, Icon, Section, Sheet } from '../kit';
import { BuildingSprite, meadowUrl } from '../kingdom/BuildingSprite';
import { ConstructionPanel } from '../kingdom/ConstructionPanel';
import { ProductionPanel } from '../kingdom/ProductionPanel';
import { StaffPanel } from '../kingdom/StaffPanel';
import { areasOf, diagnose, effectRows, upgradeReason, type Area } from '../kingdom/logic';
import css from '../kingdom/building.module.css';
import type { SheetProps } from '../shell/SheetHost';

/** Etappe des Weltwunders, die auf dem Bauplatz zu sehen ist. */
function wonderOf(state: GameState): { id: WonderId; stage: number } | null {
  let best: { id: WonderId; stage: number } | null = null, top = 0;
  for (const id of Object.keys(state.wonders) as WonderId[]) {
    const { stage, buildLeft } = state.wonders[id];
    const score = (buildLeft > 0 ? 100 : 0) + (stage > 0 && stage < 5 ? 50 : 0) + stage;
    if (score > top) { top = score; best = { id, stage }; }
  }
  return best;
}

const listing = (cost: Cost): string => entries(cost).filter(([, n]) => n >= 1).map(([res, n]) => `${short(n)} ${RESOURCE_MAP[res].name}`).join(', ');

async function askDemolish(state: GameState, b: Building, onClose: () => void): Promise<void> {
  const def = BUILDING_MAP[b.type];
  const refund = listing(demolishRefund(state, b));
  const ok = await confirm({
    title: `${def.name} abreißen?`, danger: true, confirm: 'Abreißen', icon: 'ui:demolish',
    text: `${b.level > 1 ? `Alle ${b.level} Stufen gehen verloren.` : 'Das Gebäude verschwindet.'} ${refund ? `Du erhältst zurück: ${refund}.` : 'Du erhältst nichts zurück.'}`,
  });
  if (ok && act((s) => demolish(s, b.uid), { sound: 'build_start' }).ok) onClose();
}

function visit(area: Area, b: Building): void {
  if (area.target === 'region') openSheet('region', { region: b.region! });
  else if (area.target === 'happiness') openSheet('happiness', {});
  else goto(area.target);
}

export function BuildingSheet({ uid, onClose }: SheetProps<'building'>) {
  const state = useGame();
  const b = findBuilding(state, uid);
  if (!b) {
    return (
      <Sheet title="Leerer Bauplatz" onClose={onClose}>
        <Empty icon="ui:hammer">Hier steht nichts mehr.</Empty>
        <Button block variant="primary" icon="ui:hammer" onClick={() => { onClose(); openSheet('build', {}); }}>Etwas bauen</Button>
      </Sheet>
    );
  }
  const def = BUILDING_MAP[b.type];
  const built = b.level > 0;
  const now = diagnose(state, b);
  const cap = maxLevelOf(state, b.type);
  const upgradable = built && def.maxLevel > 1 && b.type !== 'wonder';
  const finished = b.level >= def.maxLevel;
  const upgrading = built && b.buildLeft > 0;
  const slots = workerSlots(def, b.level);
  const next = upgradable && b.level < cap && !upgrading;
  const rows = built ? effectRows(state, b, next) : [];
  const areas = areasOf(b);
  const removable = b.type !== 'townhall' && b.type !== 'wonder' && built;

  const footer = upgradable && !upgrading ? (
    finished ? <p className={css.maxed}><Icon name="ui:crown" size={24} />Voll ausgebaut</p>
      : b.level >= cap ? <p className={css.maxed}><Icon name="ui:lock" size={24} />Weitere Stufen im nächsten Zeitalter</p>
        : (
          <>
            <div className={css.price}>
              <CostList cost={buildingCost(state, b.type, b.level + 1)} have={state.resources} />
              <span className="k-cost"><Icon name="ui:time" size={22} />{duration(buildDuration(state, b.type, b.level + 1))}</span>
            </div>
            <ActionButton blocker={upgradeReason(state, b)} variant="primary" icon="ui:upgrade" data-testid="upgrade" onClick={() => act((s) => upgradeBuilding(s, uid), { sound: 'build_start' })}>
              Ausbauen auf Stufe {b.level + 1}
            </ActionButton>
          </>
        )
  ) : undefined;

  return (
    <Sheet title={def.name} onClose={onClose}
      sub={`${built ? (def.maxLevel > 1 ? `Stufe ${b.level} von ${def.maxLevel}` : BUILDING_CATEGORY_NAMES[def.category]) : 'Baustelle'}${b.region ? `, ${REGION_MAP[b.region].name}` : ''}`}
      {...(footer ? { footer } : {})}>
      <div className={css.hero} style={{ backgroundImage: `url(${meadowUrl()})` }}>
        <BuildingSprite type={b.type} level={Math.max(1, b.level)} uid={b.uid} width={260} height={164} shadow wonder={b.type === 'wonder' ? wonderOf(state) : null}
          {...(built ? {} : { progress: b.buildTotal > 0 ? 1 - b.buildLeft / b.buildTotal : 0 })} />
        <span className={css.state} data-tone={now.tone} role="status"><Icon name={now.icon} size={20} />{now.label}</span>
      </div>

      {now.help && (
        <div className={css.help} data-tone={now.tone}>
          <p>{now.help}</p>
          {now.goto && <Button small onClick={() => goto(now.goto!.target)}>{now.goto.label}</Button>}
          {now.res && <Button small icon={`res:${now.res}`} onClick={() => openSheet('resource', { res: now.res! })}>{RESOURCE_MAP[now.res].name} ansehen</Button>}
          {now.id === 'paused' && <Button small variant="primary" icon="ui:play" onClick={() => act((s) => setPaused(s, uid, false))}>Fortsetzen</Button>}
        </div>
      )}

      {b.buildLeft > 0 && <ConstructionPanel b={b} onClose={onClose} />}
      {built && areas.length > 0 && (
        <div className={css.areas}>{areas.map((a) => <Button key={a.target} variant="wood" icon={a.icon} onClick={() => visit(a, b)}>{a.label}</Button>)}</div>
      )}
      {built && slots > 0 && <StaffPanel b={b} />}
      {built && def.recipes && <ProductionPanel b={b} />}

      {rows.length > 0 && (
        <Section title="Wirkung" icon="ui:sparkle" aside={next ? `jetzt und auf Stufe ${b.level + 1}` : slots > 0 && b.workers < slots ? 'bei voller Besetzung' : undefined}>
          <ul className={css.stats} data-testid="effects">
            {rows.map(({ stat, change }) => (
              <li key={stat.key} data-burden={stat.burden}><Icon name={stat.icon} size={24} /><span>{stat.label}</span>
                <b className={css.change}>{change ? <><i>{change.from}</i><Icon name="ui:arrow-right" size={16} title="wird zu" /><em data-better={change.better}>{change.to}</em></> : stat.text}</b></li>
            ))}
          </ul>
          {next && slots > 0 && b.workers < slots && <p className={css.note}>Alle Werte gelten bei voller Besetzung.</p>}
        </Section>
      )}

      <p className={css.lore}>{def.description}</p>
      <div className={css.manage}>
        {!b.region && <Button small icon="ui:move" onClick={() => { openScreen('kingdom'); beginMove(uid); }} data-testid="move">Versetzen</Button>}
        {built && (def.recipes || slots > 0) && !b.paused && <Button small icon="ui:pause" onClick={() => act((s) => setPaused(s, uid, true))} data-testid="pause">Pausieren</Button>}
        {removable && <Button small variant="danger" icon="ui:demolish" onClick={() => void askDemolish(state, b, onClose)} data-testid="demolish">Abreißen</Button>}
      </div>
    </Sheet>
  );
}
