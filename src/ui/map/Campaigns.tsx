import { useMemo, useState } from 'react';
import { EXPEDITION_MAP, TROOP_IDS, TROOP_MAP } from '../../game/data/troops';
import { REGION_MAP } from '../../game/data/regions';
import { battlePreview, expeditionBlocker, expeditionDuration, expeditionReward, homeDefense, raidStrength, recallExpedition, startExpedition, type BattleFactor, type Squad } from '../../game/systems/military';
import type { ExpeditionDef, GameState } from '../../game/types';
import { act, confirm, useGame } from '../../store';
import { duration, long, percent, signedPercent } from '../../utils/format';
import { ActionButton, Button, CostList, Empty, Icon, Pill, ProgressBar, Section, Sheet, Stepper } from '../kit';
import { EffectList } from '../effects';
import { SceneArt, Trooper } from './art';
import { Layer } from './Layer';
import { Leaf, PowerDuel } from './parts';
import { campaigns, defenseOf, lineup, squadSize, suggestSquad, type Campaign } from './queries';
import css from './map.module.css';

const tone = (chance: number): 'good' | 'bad' | 'gold' => (chance >= 0.7 ? 'good' : chance >= 0.35 ? 'gold' : 'bad');

export function Campaigns({ state, plan, onPlan }: { state: GameState; plan: string | null; onPlan: (id: string | null) => void }) {
  const { open, locked, done } = campaigns(state), at = plan ? EXPEDITION_MAP[plan] : undefined;
  return (
    <>
      <OnTheMarch state={state} />
      <Section title="Offene Feldzüge" icon="ui:expedition" aside={open.length > 0 ? `${open.length} bereit` : undefined}>
        {open.length === 0 ? <Empty icon="nav:map">Entdecke neue Regionen, dann finden sich auch Aufgaben für dein Heer.</Empty> : <ul>{open.map((c) => <CampaignRow key={c.def.id} entry={c} state={state} onOpen={onPlan} />)}</ul>}
      </Section>
      {locked.length > 0 && (
        <Section title="Gerüchte" icon="ui:scroll">
          <ul>{locked.map(({ def, lock }) => (
            <li key={def.id} className={css.later}><Icon name="ui:lock" size={24} /><span className={css.rowText}><b>{def.name}</b><span>{lock}</span></span></li>
          ))}</ul>
        </Section>
      )}
      {done.length > 0 && (
        <Section title="Ruhmestaten" icon="ui:trophy">
          <ul>{done.map(({ def }) => (
            <li key={def.id} className={css.later}><Icon name="ui:trophy" size={24} /><span className={css.rowText}><b>{def.name}</b><span>{REGION_MAP[def.region].name}</span></span></li>
          ))}</ul>
        </Section>
      )}
      {at && <CampaignSheet def={at} onClose={() => onPlan(null)} />}
    </>
  );
}

function CampaignRow({ entry: { def, won }, state, onOpen }: { entry: Campaign; state: GameState; onOpen: (id: string) => void }) {
  const all = battlePreview(state, def.id, state.military.troops), // Solange das Heer unterwegs ist, sagt der Rest daheim nichts über die Aussichten.
    armed = squadSize(state.military.troops) > 0 && !state.military.expedition;
  return (
    <li>
      <button type="button" className={css.row} onClick={() => onOpen(def.id)}>
        <SceneArt scene={`region:${def.region}`} className={css.thumb} />
        <span className={css.rowText}>
          <b>{def.name}</b><span>{REGION_MAP[def.region].name} · {duration(expeditionDuration(state, def))}{won > 0 && ` · ${won} × gewonnen`}</span>
          <span className={css.pills}>{armed ? <Pill tone={tone(all.chance)}>{all.chanceText}</Pill> : <Pill>Feindstärke {long(all.enemyPower)}</Pill>}{!def.repeatable && <Pill tone="gold">Einmalig</Pill>}</span>
        </span>
        <Icon name="ui:arrow-right" size={20} />
      </button>
    </li>
  );
}

/** Das ausgesandte Heer: Marsch durch die Zielregion, Fortschritt, Rückruf. */
function OnTheMarch({ state }: { state: GameState }) {
  const run = state.military.expedition, def = run ? EXPEDITION_MAP[run.id] : undefined;
  if (!run || !def) return null;
  const recall = async () => {
    const yes = await confirm({ title: 'Heer zurückrufen?', icon: 'ui:expedition', danger: true, confirm: 'Zurückrufen', cancel: 'Weitermarschieren', text: 'Alle Truppen kehren unversehrt heim, aber der Proviant ist verbraucht und es gibt keine Beute.' });
    if (yes) act(recallExpedition);
  };
  const { chance, chanceText } = battlePreview(state, run.id, run.troops);
  return (
    <Leaf title={def.name} icon="ui:expedition" tone="gold" aside={`noch ${duration(run.left)}`}>
      <SceneArt scene={`region:${def.region}`} label="Dein Heer auf dem Marsch" className={css.march}>
        <div className={css.column} aria-hidden>{lineup(run.troops, 5).map((id, i) => <span key={i}><Trooper id={id} pose={(Math.floor(state.time) + i) % 2 ? 'step' : 'stand'} /></span>)}</div>
      </SceneArt>
      <ProgressBar value={1 - run.left / Math.max(1, run.total)} tone="gold" smooth label={REGION_MAP[def.region].name} />
      <p className={css.pills}>{TROOP_IDS.filter((id) => (run.troops[id] ?? 0) > 0).map((id) => <Pill key={id} icon={`troop:${id}`}>{long(run.troops[id] ?? 0)} {TROOP_MAP[id].name}</Pill>)}<Pill tone={tone(chance)}>{chanceText}</Pill></p>
      <Button block icon="ui:home" onClick={() => void recall()}>Zurückrufen</Button>
    </Leaf>
  );
}

const factorText = (f: BattleFactor): string => (f.kind === 'flat' ? long(f.value) : signedPercent(f.value));

function CampaignSheet({ def, onClose }: { def: ExpeditionDef; onClose: () => void }) {
  const state = useGame(), have = state.military.troops;
  const [picked, setPicked] = useState<Squad>(() => suggestSquad(state, def.id));
  // Truppen können zwischenzeitlich entlassen oder ausgesandt worden sein
  const squad: Squad = Object.fromEntries(TROOP_IDS.map((id) => [id, Math.min(picked[id] ?? 0, have[id])]).filter(([, n]) => Number(n) > 0));
  const size = squadSize(squad), preview = battlePreview(state, def.id, squad), reward = expeditionReward(state, def.reward);
  const foes = useMemo(() => lineup(def.enemy, 6), [def]);
  const own = TROOP_IDS.filter((id) => have[id] > 0), left = homeDefense(state).total - defenseOf(state, squad), raiders = raidStrength(state);
  const hurt = TROOP_IDS.filter((id) => (preview.expectedLosses[id] ?? 0) > 0);
  const launch = () => { if (act((s) => startExpedition(s, def.id, squad), { sound: 'place' }).ok) onClose(); };
  return (
    <Layer>
      <Sheet title={def.name} sub={`${REGION_MAP[def.region].name} · ${duration(expeditionDuration(state, def))}`} onClose={onClose}
        footer={<ActionButton variant="primary" icon="ui:expedition" blocker={expeditionBlocker(state, def.id, squad)} onClick={launch}>{size > 0 ? `Mit ${long(size)} ${size === 1 ? 'Soldat' : 'Soldaten'} aufbrechen` : 'Aufbrechen'}</ActionButton>}>
        <SceneArt scene={`region:${def.region}`} label={`Feinde in ${REGION_MAP[def.region].name}`} className={css.hero}>
          <div className={css.column} data-foe aria-hidden>{foes.map((id, i) => <span key={i}><Trooper id={id} team="foe" /></span>)}</div>
        </SceneArt>
        <p className={css.lore}>{def.description}</p>
        <p className={css.pills}><b>Feind:</b>{TROOP_IDS.filter((id) => (def.enemy[id] ?? 0) > 0).map((id) => <Pill key={id} tone="bad" icon={`troop:${id}`}>{long(def.enemy[id] ?? 0)} {TROOP_MAP[id].name}</Pill>)}</p>
        <Leaf title="Dein Aufgebot" icon="ui:sword" aside={own.length > 0 ? `${long(size)} von ${long(squadSize(have))}` : undefined}>
          {own.length === 0 ? <p>In der Kaserne steht gerade niemand bereit. Hebe unter „Heer“ Rekruten aus.</p> : (
            <>
              <div className={css.quick}>
                <Button small onClick={() => setPicked(suggestSquad(state, def.id))}>Passend</Button>
                <Button small onClick={() => setPicked({ ...have })}>Alle</Button>
                <Button small onClick={() => setPicked({})}>Keine</Button>
              </div>
              <ul>
                {own.map((id) => (
                  <li key={id} className={css.pick}>
                    <Icon name={`troop:${id}`} size={32} /><span><b>{TROOP_MAP[id].name}</b><small>{long(have[id])} bereit</small></span>
                    <Stepper value={squad[id] ?? 0} max={have[id]} step={have[id] > 60 ? 5 : 1} onChange={(n) => setPicked({ ...squad, [id]: n })} label={TROOP_MAP[id].name} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Leaf>
        {size > 0 && (
          <Leaf title={preview.chanceText} icon={preview.chance >= 0.35 ? 'ui:shield' : 'ui:warning'} tone={preview.chance < 0.35 ? 'bad' : undefined} aside={`Siegchance ${percent(preview.chance)}`}>
            <PowerDuel us={preview.ourPower} foe={preview.enemyPower} foeLabel="Feind" />
            <dl className={css.sum}>
              {preview.factors.map((f) => <div key={f.label} data-side={f.side}><dt>{f.label}</dt><dd>{factorText(f)}</dd></div>)}
              <div><dt>Schlachtenglück</dt><dd>±10 %</dd></div>
            </dl>
            <p><b>Erwartete Verwundete:</b> {hurt.length === 0 ? 'keine' : hurt.map((id) => `${long(preview.expectedLosses[id] ?? 0)} ${TROOP_MAP[id].name}`).join(', ')}. Sie kehren als freie Bewohner heim.</p>
            {state.age >= 2 && <p className={left < raiders ? 'k-bad' : css.muted}>Daheim bleiben {long(left)} Verteidigung gegen etwa {long(raiders)} Stärke der Räuber.</p>}
          </Leaf>
        )}
        <Leaf title="Proviant" icon="ui:storage"><CostList cost={def.supplies} have={state.resources} /></Leaf>
        <Leaf title="Beute bei Sieg" icon="ui:coins" aside={`${long(reward.xp)} Erfahrung`}>
          <CostList cost={reward.resources} />
          {def.reward.effects && <><p className={css.muted}>{def.reward.effects.name}, wirkt {duration(def.reward.effects.duration)}:</p><EffectList effects={def.reward.effects.effects} /></>}
        </Leaf>
      </Sheet>
    </Layer>
  );
}
