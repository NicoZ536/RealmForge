import { useRef, useState } from 'react';
import { WONDER } from '../../game/data/balance-prestige';
import { GLORY, WONDER_IDS, WONDER_MAP } from '../../game/data/wonders';
import { buildBlocker, buildDuration, buildingCost } from '../../game/systems/buildings';
import { buildGlory, gloryBlocker, gloryCost, hasWonderSite, startWonderStage, wonderBlocker } from '../../game/systems/wonders';
import type { GameState, WonderId } from '../../game/types';
import { act, beginBuild, useGame } from '../../store';
import { duration } from '../../utils/format';
import { EffectList, effectText } from '../effects';
import { ActionButton, CostList, Icon, ProgressBar, Section, Sheet } from '../kit';
import { useCelebration, type CelebrateOptions } from '../quests/Celebration';
import { ROMAN } from '../quests/logic';
import { runJump } from '../quests/QuestParts';
import type { SheetProps } from '../shell/SheetHost';
import { Conditions, StageCost, StageDetails, StageStrip, StorageGaps } from '../wonders/StagePanel';
import { WonderScene } from '../wonders/WonderScene';
import { conditionJump, defaultWonder, siteConditions, siteUnderConstruction, wonderConditions, wonderEffects } from '../wonders/logic';
import s from '../wonders/wonders.module.css';

type Celebrate = (from: DOMRect, options: CelebrateOptions) => void;
const FINAL = 5;
/** Kurznamen mit weichem Trennzeichen für die schmalen Reiter. */
const SHORT_NAMES: Record<WonderId, string> = { lighthouse: 'Ewiger Leuchtturm', sky_cathedral: 'Himmels\u00ADkathedrale', world_tree: 'Welten\u00ADbaum' };

export function WondersSheet({ wonder, onClose }: SheetProps<'wonders'>) {
  const state = useGame();
  const [id, setId] = useState<WonderId>(() => wonder ?? defaultWonder(state));
  /** Angetippte Etappe; ohne Auswahl zeigt das Bild den jetzigen Stand. */
  const [preview, setPreview] = useState<number | null>(null);
  const scene = useRef<HTMLDivElement>(null);
  const { layer, celebrate } = useCelebration();

  const def = WONDER_MAP[id];
  const { stage } = state.wonders[id];
  const complete = stage >= def.stages.length;
  const selected = preview ?? Math.min(stage, def.stages.length - 1);
  const shown = preview === null ? stage : preview + 1;
  const site = hasWonderSite(state);
  const total = WONDER_IDS.reduce((sum, w) => sum + state.wonders[w].stage, 0);
  const conditions = wonderConditions(state, id);

  const choose = (next: WonderId) => {
    setId(next);
    setPreview(null);
  };
  const begin = () => {
    const rect = scene.current?.getBoundingClientRect();
    const result = act((st) => startWonderStage(st, id), { sound: 'build_start' });
    if (!result.ok || !rect) return;
    setPreview(null);
    celebrate(rect, { stamp: 'Baubeginn', bursts: ['build', 'dust', 'build'] });
  };

  const building = state.wonders[id].buildLeft > 0;
  const footer = !site ? undefined : complete || building ? undefined
    : (
      <div className={s.start}>
        <StageCost state={state} id={id} index={stage} payable />
        <ActionButton variant="primary" icon="ui:hammer" blocker={wonderBlocker(state, id)} onClick={begin}>Etappe {ROMAN[stage]} beginnen</ActionButton>
      </div>
    );

  return (
    <Sheet title="Weltwunder" lead={<Icon name="ui:crown" size={48} />} sub={total === 0 ? 'Werke für die Ewigkeit' : `${total} von ${WONDER_IDS.length * FINAL} Etappen vollendet`} onClose={onClose} footer={footer}>
      <div className={s.picker} role="tablist" aria-label="Weltwunder">
        {WONDER_IDS.map((w) => (
          <button key={w} type="button" role="tab" aria-label={WONDER_MAP[w].name} aria-selected={w === id} onClick={() => choose(w)}>
            <span className={s.pickName}>{SHORT_NAMES[w]}</span>
            <span className={s.pips} role="img" aria-label={`${state.wonders[w].stage} von ${FINAL} Etappen`}>
              {WONDER_MAP[w].stages.map((st, i) => <i key={st.name} data-on={i < state.wonders[w].stage} data-building={i === state.wonders[w].stage && state.wonders[w].buildLeft > 0} />)}
            </span>
          </button>
        ))}
      </div>
      <div ref={scene} className={s.frame}>
        <WonderScene id={id} stage={shown} height={innerHeight >= 800 ? 264 : 216}>
          {preview !== null && preview >= stage && <span className={s.ribbon}>So wird es aussehen</span>}
          {preview === null && complete && <span className={s.ribbon} data-tone="gold">Vollendet</span>}
          {preview === null && !complete && <span className={s.ribbon}>{stage === 0 ? 'Der Bauplatz' : `Stand nach Etappe ${ROMAN[stage - 1]}`}</span>}
        </WonderScene>
        <StageStrip state={state} id={id} selected={selected} onSelect={(i) => setPreview(preview === i ? null : i)} />
      </div>

      {!site && <SitePanel state={state} />}
      <StageDetails state={state} id={id} index={selected} planning={!site} priced={footer !== undefined && selected === stage} />
      {site && conditions.some((c) => !c.met) && (
        <Section title="Erst dann möglich" icon="ui:lock"><Conditions list={conditions} onOpen={(c) => runJump(conditionJump(state, c))} /></Section>
      )}
      {!site && conditions.length > 0 && (
        <Section title="Dieses Wunder verlangt außerdem" icon="ui:info"><Conditions list={conditions} /></Section>
      )}

      <Section title={def.name} icon="ui:scroll" />
      <p className={s.story}>{def.description}</p>
      {!complete && selected !== FINAL - 1 && (
        <div className={s.goal}>
          <h3><Icon name="ui:crown" size={24} />Endziel: {def.stages[FINAL - 1]!.name}</h3>
          <EffectList effects={def.stages[FINAL - 1]!.effects} />
        </div>
      )}
      {total > 0 && (
        <Section title="Das wirkt schon jetzt" icon="ui:sparkle"><EffectList effects={wonderEffects(state)} /></Section>
      )}
      <Glory state={state} celebrate={celebrate} />
      {layer}
    </Sheet>
  );
}

/** Vor dem ersten Stein: Bedingungen, Kosten und Stand des Bauplatzes. */
function SitePanel({ state }: { state: GameState }) {
  const construction = siteUnderConstruction(state);
  const conditions = siteConditions(state);
  const open = conditions.every((c) => c.met);
  const cost = buildingCost(state, 'wonder', 1);
  return (
    <article className={s.site}>
      <header><Icon name="building:wonder" size={72} /><div><h3>Zuerst: der Bauplatz</h3><p>Ein eigener Platz im Dorf, auf dem alle drei Wunder nacheinander entstehen.</p></div></header>
      {construction ? (
        <>
          <ProgressBar value={construction.buildTotal > 0 ? 1 - construction.buildLeft / construction.buildTotal : 0} tone="gold" smooth label="Wird vorbereitet" />
          <p className={s.label}>Sobald der Platz fertig ist, kann die erste Etappe beginnen.</p>
        </>
      ) : (
        <>
          <Conditions list={conditions} onOpen={(c) => runJump(conditionJump(state, c))} />
          <div className={s.price}>
            <CostList cost={cost} {...(open ? { have: state.resources } : {})} size={24} />
            <span className={s.time}><Icon name="ui:time" size={24} title="Bauzeit" />{duration(buildDuration(state, 'wonder', 1))}</span>
          </div>
          {open && (
            <>
              <StorageGaps state={state} cost={cost} />
              <ActionButton variant="primary" icon="ui:hammer" blocker={buildBlocker(state, 'wonder')} onClick={() => beginBuild('wonder')}>Bauplatz wählen</ActionButton>
            </>
          )}
        </>
      )}
    </article>
  );
}

/** Endloses Ruhmesprojekt. */
function Glory({ state, celebrate }: { state: GameState; celebrate: Celebrate }) {
  const level = state.gloryLevel;
  const unlocked = state.age >= WONDER.gloryAge;
  const cost = gloryCost(state);
  const build = (from: Element) => {
    const rect = from.getBoundingClientRect();
    const result = act((st) => buildGlory(st), { sound: 'ageup' });
    if (result.ok) celebrate(rect, { stamp: `Ruhm ${result.value}`, bursts: ['confetti', 'magic', 'coins'], gains: GLORY.effectsPerLevel.map((e) => ({ icon: 'ui:star', text: effectText(e) })) });
  };
  return (
    <section className={s.glory} data-locked={!unlocked}>
      <header>
        <Icon name="ui:trophy" size={48} />
        <div>
          <h3>Ruhmesprojekte{level > 0 && ` · ${level}`}</h3>
          <p>{unlocked ? 'Es gibt keine letzte Stufe. Jedes Projekt macht dein Reich ein Stück größer.' : `${gloryBlocker(state)}. Danach lassen sie sich ohne Ende fortsetzen.`}</p>
        </div>
      </header>
      <p className={s.label}>Je Projekt</p>
      <EffectList effects={GLORY.effectsPerLevel} />
      {level > 0 && <><p className={s.label}>Bisher</p><EffectList effects={GLORY.effectsPerLevel} scale={level} /></>}
      {unlocked && (
        <>
          <p className={s.label}>Nächstes Projekt</p>
          <CostList cost={cost} have={state.resources} size={24} />
          <StorageGaps state={state} cost={cost} />
          <ActionButton variant="gold" icon="ui:star" blocker={gloryBlocker(state)} onClick={(e) => build(e.currentTarget)}>Projekt {level + 1} vollenden</ActionButton>
        </>
      )}
    </section>
  );
}
