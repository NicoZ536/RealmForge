import { useEffect, useRef, useState } from 'react';
import { AGES } from '../../game/data/ages';
import { BUILDING_MAP } from '../../game/data/buildings';
import { RESOURCE_MAP } from '../../game/data/resources';
import { getMetric, requirementText } from '../../game/engine/metrics';
import { canAfford, capacity, exceedsCapacity, missingText } from '../../game/engine/resources';
import { advanceAge, levelGold, nextAge, xpForNext } from '../../game/systems/progression';
import { perksComplete } from '../../game/systems/prestige';
import { PRESTIGE } from '../../game/data/balance-prestige';
import type { AgeDef, Cost, GameState, Requirement } from '../../game/types';
import { act, goto, openScreen, openSheet, useGame } from '../../store';
import { long, short } from '../../utils/format';
import { EffectList } from '../effects';
import { storagePlan } from '../kingdom/logic';
import { ActionButton, CostList, Icon, Illustration, ProgressBar, Section, Sheet } from '../kit';
import { AGE_ART, AGE_ICON, softBreaks } from '../research/icons';
import { requirementTarget } from '../research/model';
import css from '../research/sheets.module.css';
import type { SheetProps } from '../shell/SheetHost';

export function AgeSheet({ onClose }: SheetProps<'age'>) {
  const state = useGame();
  const next = nextAge(state);
  const [picked, setPicked] = useState<number>(next?.index ?? state.age);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current, tab = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [picked]);

  const age = AGES[picked] ?? AGES[0]!;
  const isNext = next?.index === age.index;
  const unmet = isNext ? age.requirements.filter((r) => getMetric(state, r.metric) < r.min) : [];
  const blocker = !isNext ? null
    : unmet.length > 0 ? `Noch ${unmet.length} ${unmet.length === 1 ? 'Bedingung' : 'Bedingungen'} offen`
      : canAfford(state, age.cost) ? null : missingText(state, age.cost);

  return (
    <Sheet title="Zeitalter" sub={`${state.kingdomName} · ${AGES[state.age]?.name}`} lead={<Icon name="ui:crown" size={36} />} onClose={onClose}
      {...(isNext ? { footer: (
        <ActionButton blocker={blocker} variant="gold" icon="ui:crown" onClick={() => { if (act(advanceAge).ok) onClose(); }}>Ins {age.name.replace(/^Goldenes/, 'Goldene')} aufsteigen</ActionButton>
      ) } : {})}>
      <LevelRow state={state} />
      <div className={css.timeline} role="tablist" aria-label="Zeitleiste" ref={strip}>
        {AGES.map((a) => {
          const reached = a.index <= state.age;
          return (
            <button key={a.id} type="button" role="tab" aria-selected={a.index === age.index} className={css.era} data-reached={reached} data-now={a.index === state.age} onClick={() => setPicked(a.index)}
              aria-label={`${a.name}${a.index === state.age ? ', dein Zeitalter' : reached ? ', erreicht' : ', noch nicht erreicht'}`}>
              <span className={css.medal}><Icon name={AGE_ICON[a.index] ?? 'ui:crown'} size={48} />
                {!reached && <Icon name="ui:lock" size={20} className={css.medalLock ?? ''} />}</span>
              <span className={css.eraName}>{softBreaks(a.name)}</span>
            </button>
          );
        })}
      </div>
      <Era key={age.id} state={state} age={age} />
      <button type="button" className={css.bigLink} onClick={() => openSheet('prestige', {})}>
        <Icon name="ui:legacy" size={36} />
        <span>Dynastie und Vermächtnis<small>{state.prestige.points > 0 && !perksComplete(state) ? `${state.prestige.points} ${state.prestige.points === 1 ? 'Vermächtnispunkt' : 'Vermächtnispunkte'} zu vergeben`
          : state.age >= PRESTIGE.minAge ? 'Gründe eine neue Dynastie mit bleibenden Vorteilen' : `Neue Dynastie ab dem Zeitalter „${AGES[PRESTIGE.minAge]?.name}“`}</small></span>
        <Icon name="ui:arrow-right" size={20} />
      </button>
    </Sheet>
  );
}

function LevelRow({ state }: { state: GameState }) {
  const need = xpForNext(state.level);
  return (
    <div className={css.level}>
      <span className={css.levelBadge}><small>Level</small>{state.level}</span>
      <div>
        <ProgressBar value={state.xp / need} tone="gold" label={`${short(state.xp)} / ${short(need)} Erfahrung`} />
        <p>Level {state.level + 1} bringt 1 Talentpunkt und {long(levelGold(state.level + 1))} Gold</p>
      </div>
      {state.talentPoints > 0 && (
        <button type="button" className={css.talentCall} onClick={() => goto('talents')} aria-label={`${state.talentPoints} Talentpunkte verteilen`}>
          <Icon name="ui:star" size={24} /><span>{state.talentPoints} frei</span>
        </button>
      )}
    </div>
  );
}

function Era({ state, age }: { state: GameState; age: AgeDef }) {
  const gap = age.index - state.age;
  return (
    <>
      <div className={css.hero}>
        <div className={css.heroArt}><Illustration id={AGE_ART[age.index] ?? 'castle'} /></div>
        <div className={css.heroText}><h2>{age.name}</h2><p>{age.tagline}</p></div>
        <span className={css.heroTag} data-tone={gap === 0 ? 'now' : gap < 0 ? 'past' : 'future'}>{gap === 0 ? 'Dein Zeitalter' : gap < 0 ? 'Erreicht' : gap === 1 ? 'Nächstes Ziel' : 'Fernes Ziel'}</span>
      </div>
      <p className={css.lore}>{age.description}</p>
      {gap > 0 && (
        <Section title="Bedingungen" icon="ui:quest" {...(gap > 1 ? { aside: `erst nach: ${AGES[age.index - 1]?.name}` } : {})}>
          <ul className={css.conditions}>{age.requirements.map((r) => <Condition key={r.metric} state={state} requirement={r} />)}</ul>
        </Section>
      )}
      {gap > 0 && <Section title="Kosten des Aufstiegs" icon="ui:coins"><CostList cost={age.cost} have={state.resources} />{gap === 1 && <Storage state={state} cost={age.cost} />}</Section>}
      {age.effects.length > 0 && <Section title={gap > 0 ? 'Bringt deinem Reich' : 'Wirkung'} icon="ui:sparkle"><EffectList effects={age.effects} /></Section>}
      {age.highlights.length > 0 && (
        <Section title={gap > 0 ? 'Das erwartet dich' : 'Neu in diesem Zeitalter'} icon="ui:gift">
          <ul className={css.highlights}>{age.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
        </Section>
      )}
    </>
  );
}

/** Kosten über der Lagergrenze: Warten hilft nicht, also direkt zum passenden Bau führen. */
function Storage({ state, cost }: { state: GameState; cost: Cost }) {
  const small = exceedsCapacity(state, cost).filter((res) => state.resources[res] < (cost[res] ?? 0));
  const plans = small.map((res) => storagePlan(state, res));
  return plans.map((plan, i) => {
    if (!plan || plans.findIndex((p) => p?.type === plan.type) !== i) return null;
    const { name } = BUILDING_MAP[plan.type];
    const room = small.filter((_, k) => plans[k]?.type === plan.type).map((res) => `${long(capacity(state, res))} von ${long(cost[res] ?? 0)} ${RESOURCE_MAP[res].name}`);
    return (
      <button key={plan.type} type="button" className={css.warn} onClick={() => (plan.uid === undefined ? openSheet('build', { type: plan.type }) : openSheet('building', { uid: plan.uid }))}>
        <Icon name="ui:storage" size={36} />
        <span><strong>{name} {plan.running ? 'ist im Bau' : plan.uid === undefined ? 'errichten' : 'ausbauen'}</strong>Es passen erst {room.join(', ')} hinein.</span>
        <Icon name="ui:arrow-right" size={20} />
      </button>
    );
  });
}

function Condition({ state, requirement }: { state: GameState; requirement: Requirement }) {
  const value = getMetric(state, requirement.metric);
  const met = value >= requirement.min;
  const target = met ? null : requirementTarget(state, requirement.metric);
  const content = (
    <>
      <Icon name={met ? 'ui:check' : 'ui:lock'} size={24} />
      <span className={css.conditionText}>
        <span>{requirementText(requirement)}</span>
        {!met && <ProgressBar value={value / requirement.min} tone="gold" label={`${short(value)} / ${short(requirement.min)}`} />}
      </span>
      {target && <Icon name="ui:arrow-right" size={20} />}
    </>
  );
  if (!target) return <li data-met={met}><div>{content}</div></li>;
  const go = () => {
    if ('goto' in target) goto(target.goto);
    else if ('building' in target) openSheet('building', { uid: target.building });
    else { openScreen('population'); openSheet('happiness', {}); }
  };
  return <li data-met={met}><button type="button" onClick={go}>{content}</button></li>;
}
