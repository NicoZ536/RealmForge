import { BUILDING_MAP } from '../../game/data/buildings';
import { REGION } from '../../game/data/balance-world';
import { RECIPE_MAP } from '../../game/data/recipes';
import { REGION_MAP } from '../../game/data/regions';
import { RESOURCE_MAP } from '../../game/data/resources';
import { derived } from '../../game/engine/derived';
import { buildBlocker, buildDuration, buildingCost, constructionQueue, isUnlocked, placeRegional, upgradeBlocker, upgradeBuilding } from '../../game/systems/buildings';
import { armyPower, availableExpeditions } from '../../game/systems/military';
import {
  challengeBlocker, claimBlocker, claimRegion, completeChallenge, currentExploration, exploreBlocker, exploreDuration, exploreRegion,
  outpostBlocker, outpostUpgradeCost, regionProductionBonus, roadBlocker, roadUpgradeCost, upgradeOutpost, upgradeRoad,
} from '../../game/systems/regions';
import type { BuildingTypeId, Cost, GameState, RegionDef, RegionId, ResourceId } from '../../game/types';
import { act, openScreen, openSheet, useGame } from '../../store';
import { duration, long, percent } from '../../utils/format';
import { ActionButton, Button, CostList, Icon, Pill, ProgressBar, Sheet } from '../kit';
import { EffectList, effectText } from '../effects';
import { SceneArt } from '../map/art';
import { Goods, Leaf, NeedList, Pips } from '../map/parts';
import { exploreNeeds, needs, OUTPOST_STEP, regionPhase, ROAD_STEP, type Need, type RegionPhase } from '../map/queries';
import type { SheetProps } from '../shell/SheetHost';
import css from '../map/map.module.css';

const STATUS: Record<RegionPhase, string> = {
  home: 'Deine Heimat', locked: 'Unerforscht', open: 'Unerforscht', exploring: 'Kundschafter unterwegs', discovered: 'Entdeckt, noch herrenlos', claimed: 'Teil deines Reiches',
};

export function RegionSheet({ region, onClose }: SheetProps<'region'>) {
  const state = useGame();
  const def = REGION_MAP[region], phase = regionPhase(state, region);
  const known = phase === 'home' || phase === 'claimed' || phase === 'discovered';
  return (
    <Sheet title={def.name} sub={STATUS[phase]} onClose={onClose} footer={phase === 'open' || phase === 'locked' || phase === 'discovered' ? <Footer state={state} def={def} phase={phase} /> : undefined}>
      <SceneArt scene={`${known ? 'region' : 'sketch'}:${region}`} label={known ? def.name : `Skizze: ${def.name}`} className={css.hero}>
        {state.regions[region].challengeDone && <span className={css.heroBadge}><Pill tone="gold" icon="ui:trophy">Gemeistert</Pill></span>}
      </SceneArt>
      <p className={css.lore}>{def.description}</p>
      {phase === 'exploring' && <Scouting state={state} />}
      {(phase === 'locked' || phase === 'open') && (
        <Leaf title={phase === 'open' ? 'Der Weg ist frei' : 'Das fehlt noch'} icon="ui:expedition" aside={`Dauer ${duration(exploreDuration(state, region))}`}>
          <NeedList list={exploreNeeds(state, region)} />
          <CostLine label="Proviant und Sold" cost={def.explore.cost} state={state} />
        </Leaf>
      )}
      {phase === 'discovered' && <ClaimPlan state={state} def={def} />}
      {phase === 'claimed' && <Settlement state={state} def={def} />}
      {phase === 'home' && (
        <Leaf title="Das Herz des Reiches" icon="ui:home">
          <p>Häuser, Felder und Wege deiner Heimat baust du auf der Dorfkarte.</p>
          <Button block icon="nav:kingdom" onClick={() => openScreen('kingdom')}>Zur Dorfkarte</Button>
        </Leaf>
      )}
      <Riches def={def} claimed={phase === 'claimed' || phase === 'home'} />
      {(phase === 'claimed' || phase === 'home') && <Challenge state={state} def={def} />}
      <Missions state={state} region={region} />
    </Sheet>
  );
}

function CostLine({ label, cost, state }: { label: string; cost: Cost; state: GameState }) {
  return <div className={css.costLine}><span>{label}</span><CostList cost={cost} have={state.resources} /></div>;
}

function Footer({ state, def, phase }: { state: GameState; def: RegionDef; phase: 'open' | 'locked' | 'discovered' }) {
  if (phase === 'discovered') {
    return <ActionButton variant="gold" icon="ui:outpost" blocker={claimBlocker(state, def.id)} onClick={() => act((s) => claimRegion(s, def.id), { sound: 'quest' })}>Region erschließen</ActionButton>;
  }
  return <ActionButton variant="primary" icon="ui:expedition" blocker={exploreBlocker(state, def.id)} onClick={() => act((s) => exploreRegion(s, def.id), { sound: 'place' })}>Kundschafter entsenden</ActionButton>;
}

function Scouting({ state }: { state: GameState }) {
  const run = currentExploration(state);
  if (!run) return null;
  return (
    <Leaf title="Kundschafter unterwegs" icon="ui:expedition" aside={`noch ${duration(run.secondsLeft)}`}>
      <ProgressBar value={run.progress} tone="gold" smooth label={percent(run.progress)} />
      <p>Sie zeichnen Wege, Quellen und Vorkommen in die Karte. Danach kannst du das Land erschließen.</p>
    </Leaf>
  );
}

function ClaimPlan({ state, def }: { state: GameState; def: RegionDef }) {
  const power = armyPower(state), list: Need[] = [{ text: `Heeresstärke ${long(def.claim.minPower)} (du hast ${long(power)})`, met: power >= def.claim.minPower }];
  return (
    <>
      <Leaf title="Erschließen" icon="ui:outpost">
        <NeedList list={list} />
        <CostLine label="Kosten" cost={def.claim.cost} state={state} />
        {power < def.claim.minPower && <Button block icon="ui:sword" onClick={() => openScreen('map', 'military')}>Heer aufstellen</Button>}
      </Leaf>
      <Leaf title="Hier lässt sich bauen" icon="ui:hammer">
        <ul className={css.plots}>
          {def.buildings.map((type) => (
            <li key={type} className={css.plot}>
              <Icon name={`building:${type}`} size={72} />
              <div><b>{BUILDING_MAP[type].name}</b><Yields type={type} /></div>
            </li>
          ))}
        </ul>
      </Leaf>
    </>
  );
}

/** Vorkommen und dauerhafte Boni der Region. */
function Riches({ def, claimed }: { def: RegionDef; claimed: boolean }) {
  return (
    <Leaf title="Vorkommen" icon="ui:sparkle">
      <Goods list={def.resources} />
      <p className={css.muted}>{claimed ? 'Bonus für dein ganzes Reich:' : 'Bonus nach der Erschließung:'}</p>
      <EffectList effects={def.effects} />
    </Leaf>
  );
}

function Yields({ type }: { type: BuildingTypeId }) {
  const def = BUILDING_MAP[type];
  const goods = [...new Set((def.recipes ?? []).flatMap((id) => Object.keys(RECIPE_MAP[id].outputs) as ResourceId[]))];
  return (
    <span className={css.yields}>
      Liefert {goods.map((res) => <Icon key={res} name={`res:${res}`} size={24} title={RESOURCE_MAP[res].name} />)}
      {def.effectsPerLevel?.map((e) => <Pill key={e.mod} tone="good">{effectText(e)} je Stufe</Pill>)}
    </span>
  );
}

function Settlement({ state, def }: { state: GameState; def: RegionDef }) {
  const r = state.regions[def.id], bonus = regionProductionBonus(state, def.id), id: RegionId = def.id;
  return (
    <>
      <Leaf title="Regionalgebäude" icon="ui:hammer" aside={bonus > 0 ? `+${percent(bonus)} Ertrag` : undefined}>
        <ul className={css.plots}>{def.buildings.map((type) => <Plot key={type} type={type} state={state} />)}</ul>
      </Leaf>
      <Leaf title="Straße" icon="ui:road" aside={<Pips value={r.road} max={REGION.maxRoad} label="Straße" />}>
        <p>Jede Stufe bringt den Gebäuden hier <b>+{percent(ROAD_STEP)}</b> Ertrag.{r.road > 0 && ` Derzeit +${percent(r.road * ROAD_STEP)}.`}</p>
        {r.road < REGION.maxRoad ? (
          <>
            <CostLine label={`Stufe ${r.road + 1}`} cost={roadUpgradeCost(state, id)} state={state} />
            <ActionButton icon="ui:upgrade" blocker={roadBlocker(state, id)} onClick={() => act((s) => upgradeRoad(s, id), { sound: 'build_done' })}>{r.road === 0 ? 'Straße anlegen' : 'Straße ausbauen'}</ActionButton>
          </>
        ) : <Pill tone="gold" icon="ui:check">Voll ausgebaut</Pill>}
      </Leaf>
      <Leaf title="Außenposten" icon="ui:outpost" aside={<Pips value={r.outpost} max={REGION.maxOutpost} label="Außenposten" />}>
        <p>Jede Stufe bringt hier <b>+{percent(OUTPOST_STEP)}</b> Ertrag und schützt das ganze Reich.</p>
        <EffectList effects={REGION.outpostEffectsPerLevel} />
        {r.outpost < REGION.maxOutpost ? (
          <>
            <CostLine label={`Stufe ${r.outpost + 1}`} cost={outpostUpgradeCost(state, id)} state={state} />
            <ActionButton icon="ui:upgrade" blocker={outpostBlocker(state, id)} onClick={() => act((s) => upgradeOutpost(s, id), { sound: 'build_done' })}>{r.outpost === 0 ? 'Außenposten errichten' : 'Außenposten ausbauen'}</ActionButton>
          </>
        ) : <p><Pill tone="gold" icon="ui:check">Voll ausgebaut</Pill></p>}
      </Leaf>
    </>
  );
}

/** Ein Bauplatz: leer, im Bau oder mit fertigem Gebäude. */
function Plot({ type, state }: { type: BuildingTypeId; state: GameState }) {
  const def = BUILDING_MAP[type], built = state.buildings.find((b) => b.type === type);
  if (!built) {
    const open = isUnlocked(state, type);
    return (
      <li className={css.plot} data-empty>
        <Icon name={`building:${type}`} size={72} />
        <div>
          <b>{def.name}</b>
          <Yields type={type} />
          <CostList cost={buildingCost(state, type, 1)} have={state.resources} />
          <span className={css.muted}>Bauzeit {duration(buildDuration(state, type, 1))}</span>
        </div>
        <ActionButton variant={open ? 'primary' : 'default'} icon="ui:hammer" blocker={buildBlocker(state, type)} onClick={() => act((s) => placeRegional(s, type))}>Errichten</ActionButton>
      </li>
    );
  }
  const working = built.buildLeft > 0, next = built.level + 1, blocker = upgradeBlocker(state, built), full = built.level >= def.maxLevel;
  const waiting = working && constructionQueue(state).indexOf(built) >= derived(state).builderSlots;
  return (
    <li className={css.plot}>
      <button type="button" className={css.plotOpen} aria-label={`${def.name} ansehen`} onClick={() => openSheet('building', { uid: built.uid })}>
        <Icon name={`building:${type}`} size={72} />
        <span><b>{def.name}</b><span className={css.muted}>{built.level > 0 ? `Stufe ${built.level}` : 'Im Bau'}{built.level > 0 && ` · ${built.workers} Arbeiter`}</span><Yields type={type} /></span>
        <Icon name="ui:arrow-right" size={20} />
      </button>
      {working && <ProgressBar value={1 - built.buildLeft / Math.max(1, built.buildTotal)} tone="gold" smooth={!waiting} label={waiting ? 'Wartet auf einen Bautrupp' : `${built.level === 0 ? 'Fertig' : `Stufe ${next}`} in ${duration(built.buildLeft)}`} />}
      {!working && !full && (
        <>
          <div className={css.costLine}><span>Stufe {next}<br /><small>{duration(buildDuration(state, type, next))}</small></span><CostList cost={buildingCost(state, type, next)} have={state.resources} /></div>
          <ActionButton icon="ui:upgrade" blocker={blocker} onClick={() => act((s) => upgradeBuilding(s, built.uid))}>Ausbauen</ActionButton>
        </>
      )}
      {full && <Pill tone="gold" icon="ui:check">Voll ausgebaut</Pill>}
    </li>
  );
}

function Challenge({ state, def }: { state: GameState; def: RegionDef }) {
  const { challenge } = def, done = state.regions[def.id].challengeDone, power = armyPower(state);
  const list = needs(state, challenge.requirements);
  if (challenge.minPower) list.push({ text: `Heeresstärke ${long(challenge.minPower)} (du hast ${long(power)})`, met: power >= challenge.minPower });
  return (
    <Leaf title={challenge.name} icon="ui:trophy" tone="gold" aside={done ? 'Gemeistert' : 'Herausforderung'}>
      <p className={css.story}>{challenge.description}</p>
      {!done && <NeedList list={list} />}
      {!done && <CostLine label="Einsatz" cost={challenge.cost} state={state} />}
      <p className={css.muted}>{done ? 'Dein Lohn:' : 'Lohn auf Dauer:'}</p>
      <EffectList effects={challenge.effects} />
      {!done && (
        <ActionButton variant="gold" icon="ui:trophy" blocker={challengeBlocker(state, def.id)} onClick={() => act((s) => completeChallenge(s, def.id), { sound: 'quest' })}>Herausforderung annehmen</ActionButton>
      )}
    </Leaf>
  );
}

/** Hinweis auf Einsätze, die in dieser Region offenstehen. */
function Missions({ state, region }: { state: GameState; region: RegionId }) {
  const list = state.age >= 2 ? availableExpeditions(state).filter((e) => e.region === region) : [];
  if (list.length === 0) return null;
  return (
    <Leaf title="Einsätze für dein Heer" icon="ui:sword">
      {list.map((e) => (
        <button key={e.id} type="button" className={css.linkRow} onClick={() => openScreen('map', 'military', { view: 'campaigns', expedition: e.id })}>
          <span>{e.name}</span><Icon name="ui:arrow-right" size={20} />
        </button>
      ))}
    </Leaf>
  );
}

