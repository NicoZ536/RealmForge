import { PERK_MAP, PERKS } from '../../game/data/prestige';
import { RESOURCE_MAP } from '../../game/data/resources';
import { TECH_MAP } from '../../game/data/techs';
import { entries } from '../../game/engine/resources';
import { buyPerk, perkBlocker, perkCost, perkRank, perksComplete } from '../../game/systems/prestige';
import type { GameState, PerkDef } from '../../game/types';
import { act } from '../../store';
import { EffectList } from '../effects';
import { ActionButton, Button, Icon } from '../kit';
import { EffectSteps } from './EffectSteps';
import { PERK_ICON, softBreaks } from './icons';
import { Plate, type PlateLook } from './Tree';
import css from './sheets.module.css';

/** Startvorteile bei `rank` Rängen im Klartext. */
export function startText(def: PerkDef, rank: number): string | null {
  if (!def.start || rank < 1) return null;
  const parts = [
    ...entries(def.start.resources ?? {}).map(([res, amount]) => `${(amount * rank).toLocaleString('de-DE')} ${RESOURCE_MAP[res].name}`),
    ...(def.start.techs ?? []).slice(0, rank).map((id) => TECH_MAP[id]?.name ?? id),
    ...(def.start.population ? [`${def.start.population * rank} Bewohner mehr`] : []),
  ];
  return `Zum Start: ${parts.join(', ')}`;
}

export function PerkGrid({ state, selected, onSelect }: { state: GameState; selected: string; onSelect: (id: string) => void }) {
  const { points, totalPoints } = state.prestige;
  return (
    <>
      <p className={css.lore}>{totalPoints === 0
        ? 'Vermächtnispunkte erhältst du, wenn du eine neue Dynastie gründest. Vermächtnisse gelten dann für alle Zeit.'
        : perksComplete(state) ? 'Alle Vermächtnisse sind erworben. Sie gelten in jeder künftigen Dynastie.'
          : `${points === 1 ? 'Ein Vermächtnispunkt' : `${points} Vermächtnispunkte`} zu vergeben. Vermächtnisse gelten sofort und in jeder künftigen Dynastie.`}</p>
      <div className={css.perks}>
        {PERKS.map((def) => {
          const rank = perkRank(state, def.id);
          const maxed = rank >= def.maxRank;
          const locked = !!def.requires && perkRank(state, def.requires) < 1;
          const look: PlateLook = maxed ? 'done' : locked ? 'locked' : perkBlocker(state, def.id) === null ? 'ready' : rank > 0 ? 'queued' : 'poor';
          return (
            <button key={def.id} type="button" className={css.perk} aria-pressed={def.id === selected} aria-label={`${def.name}: Rang ${rank} von ${def.maxRank}${locked ? ', gesperrt' : ''}`} onClick={() => onSelect(def.id)}>
              <Plate icon={PERK_ICON[def.id] ?? 'ui:legacy'} look={look} badge={locked ? { icon: 'ui:lock', tone: 'dark' } : { text: `${rank}/${def.maxRank}`, tone: maxed ? 'good' : rank > 0 ? 'blue' : 'dark' }} />
              <span>{softBreaks(def.name)}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Fußbereich des Blattes: Wirkung und Kauf des gewählten Vermächtnisses. */
export function PerkDetail({ state, id }: { state: GameState; id: string }) {
  const def = PERK_MAP[id];
  if (!def) return null;
  const rank = perkRank(state, id);
  const maxed = rank >= def.maxRank;
  const cost = perkCost(def, rank);
  const start = startText(def, maxed ? rank : rank + 1);
  return (
    <div className={css.perkDetail} aria-live="polite">
      <h3>{def.name}<small>Rang {rank} von {def.maxRank}</small></h3>
      <p>{def.description}</p>
      <div className={css.perkLine}>
        {maxed ? <EffectList effects={def.effectsPerRank} scale={rank} /> : <EffectSteps effects={def.effectsPerRank} rank={rank} />}
        {start && <span className={css.start}>{start}</span>}
      </div>
      {maxed
        ? <Button block disabled icon="ui:check">Höchster Rang erreicht</Button>
        : (
          <ActionButton blocker={perkBlocker(state, id)} variant="gold" onClick={() => act((s) => buyPerk(s, id), { sound: 'upgrade' })}>
            <span className={css.price}>Aufnehmen für {cost}<Icon name="ui:legacy" size={24} /></span>
          </ActionButton>
        )}
    </div>
  );
}
