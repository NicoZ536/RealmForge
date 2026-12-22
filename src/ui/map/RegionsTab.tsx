import { EXPEDITION_MAP } from '../../game/data/troops';
import { HOME_REGION, REGION_IDS, REGION_MAP } from '../../game/data/regions';
import { challengeBlocker, claimBlocker, currentExploration, exploreBlocker } from '../../game/systems/regions';
import { raidForecast } from '../../game/systems/military';
import type { GameState, RegionId } from '../../game/types';
import { openScreen, openSheet } from '../../store';
import { duration } from '../../utils/format';
import { Icon, Section } from '../kit';
import { SceneArt } from './art';
import { exploreNeeds, regionPhase, type RegionPhase } from './queries';
import { WorldMap } from './WorldMap';
import css from './map.module.css';

export function RegionsTab({ state }: { state: GameState }) {
  return (
    <>
      <div className={css.bleed}>
        <Strip state={state} />
        <WorldMap state={state} />
      </div>
      <Section title="Alle Regionen" icon="nav:map" aside={`${REGION_IDS.filter((id) => state.regions[id].status === 'claimed').length} von ${REGION_IDS.length} erschlossen`}>
        <ul>
          {sorted(state).map(([id, phase]) => <RegionRow key={id} id={id} phase={phase} state={state} />)}
        </ul>
      </Section>
    </>
  );
}

/** Was gerade unterwegs ist – haftet beim Scrollen am oberen Rand. */
function Strip({ state }: { state: GameState }) {
  const run = currentExploration(state), army = state.military.expedition, raid = raidForecast(state);
  if (!run && !army && !raid.warned && state.age >= 2) return null;
  return (
    <div className={css.strip}>
      {state.age < 2 && <p className={css.stripRow}><Icon name="ui:lock" size={20} /><span>Im Mittelalter brechen deine ersten Kundschafter auf.</span></p>}
      {raid.warned && (
        <button type="button" className={css.stripRow} data-tone="bad" onClick={() => openScreen('map', 'military')}>
          <Icon name="ui:warning" size={20} /><span>Räuber sammeln sich an der Grenze</span><b>{duration(raid.secondsLeft)}</b>
        </button>
      )}
      {run && (
        <button type="button" className={css.stripRow} onClick={() => openSheet('region', { region: run.region })}>
          <Icon name="ui:expedition" size={20} /><span>Kundschafter: {REGION_MAP[run.region].name}</span><b>{duration(run.secondsLeft)}</b>
        </button>
      )}
      {army && (
        <button type="button" className={css.stripRow} onClick={() => openScreen('map', 'military', { view: 'campaigns' })}>
          <Icon name="ui:sword" size={20} /><span>Heer: {EXPEDITION_MAP[army.id]?.name}</span><b>{duration(army.left)}</b>
        </button>
      )}
    </div>
  );
}

const ORDER: Record<RegionPhase, number> = { exploring: 0, discovered: 1, open: 2, home: 3, claimed: 4, locked: 5 };
const sorted = (state: GameState): [RegionId, RegionPhase][] =>
  REGION_IDS.map((id): [RegionId, RegionPhase] => [id, regionPhase(state, id)]).sort((a, b) => ORDER[a[1]] - ORDER[b[1]] || REGION_MAP[a[0]].age - REGION_MAP[b[0]].age);

function rowText(state: GameState, id: RegionId, phase: RegionPhase): string {
  const r = state.regions[id];
  switch (phase) {
    case 'home': return !r.challengeDone && !challengeBlocker(state, id) ? 'Herausforderung wartet' : 'Deine Heimat';
    case 'locked': return exploreNeeds(state, id).find((n) => !n.met)?.text ?? 'Unerforscht';
    case 'open': return exploreBlocker(state, id) ?? 'Kundschafter können aufbrechen';
    case 'exploring': return `Wird erkundet, noch ${duration(currentExploration(state)?.secondsLeft ?? 0)}`;
    case 'discovered': return claimBlocker(state, id) ?? 'Bereit zur Erschließung';
    case 'claimed': return !r.challengeDone && !challengeBlocker(state, id) ? 'Herausforderung wartet' : `Straße ${r.road} · Außenposten ${r.outpost}`;
  }
}
function RegionRow({ id, phase, state }: { id: RegionId; phase: RegionPhase; state: GameState }) {
  const known = phase === 'claimed' || phase === 'discovered' || id === HOME_REGION;
  return (
    <li>
      <button type="button" className={css.row} onClick={() => openSheet('region', { region: id })}>
        <SceneArt scene={`${known ? 'region' : 'sketch'}:${id}`} className={css.thumb} />
        <span className={css.rowText}><b>{REGION_MAP[id].name}</b><span>{rowText(state, id, phase)}</span></span>
        {phase === 'locked' ? <Icon name="ui:lock" size={20} /> : state.regions[id].challengeDone ? <Icon name="ui:trophy" size={24} title="Herausforderung gemeistert" /> : <Icon name="ui:arrow-right" size={20} />}
      </button>
    </li>
  );
}
