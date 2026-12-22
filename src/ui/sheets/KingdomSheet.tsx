import { useState } from 'react';
import { DIPLOMACY, GIFT, KINGDOM_MOOD, MISSIONS } from '../../game/data/balance-diplomacy';
import { KINGDOM_MAP } from '../../game/data/kingdoms';
import { RESOURCE_IDS, RESOURCE_MAP } from '../../game/data/resources';
import { canAfford, missingText } from '../../game/engine/resources';
import {
  activeMissions, allianceBlocker, allianceCost, discoveryHints, formAlliance, giftBlocker, giftSizes, missionBlocker, missionCost, missionGain, missionSlots,
  previewGift, relationBaseline, sendGift, signTreaty, startMission, treatyBlocker, treatyCost,
} from '../../game/systems/diplomacy';
import { requirementText, meets } from '../../game/engine/metrics';
import type { GameState, KingdomDef, ResourceId } from '../../game/types';
import { act, useGame } from '../../store';
import { duration, long, short } from '../../utils/format';
import { ActionButton, Button, CostList, Icon, Pill, Sheet } from '../kit';
import { EffectList } from '../effects';
import { SceneArt } from '../map/art';
import { ConflictPanel, MissionProgress, RelationMeter } from '../map/diplomacy-parts';
import { Goods, Leaf, NeedList } from '../map/parts';
import type { SheetProps } from '../shell/SheetHost';
import css from '../map/map.module.css';

const points = (v: number): string => `${v >= 0 ? '+' : '−'}${Math.abs(v).toLocaleString('de-DE', { maximumFractionDigits: 1 })}`;

export function KingdomSheet({ kingdom: id, onClose }: SheetProps<'kingdom'>) {
  const state = useGame(), def = KINGDOM_MAP[id], k = state.kingdoms[id];
  if (!k.discovered) return <Stranger def={def} state={state} onClose={onClose} />;
  const rest = relationBaseline(state, id), drifting = Math.abs(rest - k.relation) >= 1;
  return (
    <Sheet title={def.name} sub={def.ruler} lead={<Icon name={`crest:${id}`} size={48} />} onClose={onClose}>
      <SceneArt scene={`court:${id}`} label={`Hof von ${def.name}`} className={css.hero} />
      <p className={css.lore}>{def.description} <b>{def.temperament}.</b></p>
      <Leaf title="Beziehung" icon="ui:happy">
        <RelationMeter relation={k.relation} marks />
        <p className={css.muted}>
          {drifting ? `Ohne Zutun ${rest > k.relation ? 'steigt' : 'sinkt'} sie langsam auf ${points(Math.round(rest))}.` : 'Sie ist im Gleichgewicht.'}
          {!k.treaty && KINGDOM_MOOD[id].aggression > 0 && ' Bei angespannter Lage drohen Tributforderungen, ein Vertrag schützt davor.'}
        </p>
      </Leaf>
      {k.conflict && <ConflictPanel state={state} id={id} />}
      <Pacts def={def} state={state} />
      <Envoys def={def} state={state} />
      <Gifts def={def} state={state} />
      <Leaf title="Handel" icon="ui:trade">
        <p className={css.muted}>Kauft zu guten Preisen:</p><Goods list={def.buys} />
        <p className={css.muted}>Verkauft günstig:</p><Goods list={def.sells} />
      </Leaf>
    </Sheet>
  );
}

function Stranger({ def, state, onClose }: { def: KingdomDef; state: GameState; onClose: () => void }) {
  const open = discoveryHints(state, def.id);
  return (
    <Sheet title={def.name} sub="Noch kein Kontakt" lead={<span className={css.crestDim}><Icon name={`crest:${def.id}`} size={48} /></span>} onClose={onClose}>
      <SceneArt scene={`court:${def.id}`} label={`Ferne Ansicht von ${def.name}`} className={`${css.hero} ${css.heroFar}`} />
      <p className={css.lore}>{def.description}</p>
      <Leaf title="So nimmt man Kontakt auf" icon="ui:chat">
        <NeedList list={[{ metric: 'age', min: def.age }, ...def.requires].map((r) => ({ text: requirementText(r), met: meets(state, r) }))} />
        <p>{open.length === 0 ? 'Gesandte sind schon unterwegs und treffen in Kürze ein.' : 'Sobald alles erfüllt ist, schickt das Reich von selbst Gesandte.'}</p>
      </Leaf>
      <Leaf title="Was dir ein Freund dort bringt" icon="ui:treaty">
        <p className={css.muted}>Handelsvertrag</p><EffectList effects={def.treatyEffects} />
        <p className={css.muted}>Bündnis</p><EffectList effects={def.allianceEffects} />
      </Leaf>
    </Sheet>
  );
}

function Pacts({ def, state }: { def: KingdomDef; state: GameState }) {
  const { id } = def, k = state.kingdoms[id];
  return (
    <Leaf title="Abkommen" icon="ui:treaty">
      <div className={css.pact} data-signed={k.treaty}>
        <h4><Icon name="ui:treaty" size={24} />Handelsvertrag{k.treaty && <Pill tone="good" icon="ui:check">Besiegelt</Pill>}</h4>
        <EffectList effects={def.treatyEffects} />
        {!k.treaty && (
          <>
            <div className={css.costLine}><span>Ab Beziehung {DIPLOMACY.treatyRelation}</span><CostList cost={treatyCost(state, id)} have={state.resources} /></div>
            <ActionButton variant="primary" icon="ui:treaty" blocker={treatyBlocker(state, id)} onClick={() => act((s) => signTreaty(s, id), { sound: 'quest' })}>Vertrag besiegeln</ActionButton>
          </>
        )}
        {k.treaty && <p className={css.muted}>Er endet, wenn die Beziehung unter {DIPLOMACY.treatyBreak} fällt.</p>}
      </div>
      <div className={css.pact} data-signed={k.alliance}>
        <h4><Icon name="ui:alliance" size={24} />Bündnis{k.alliance && <Pill tone="gold" icon="ui:check">Geschlossen</Pill>}</h4>
        <EffectList effects={def.allianceEffects} />
        {!k.alliance && (
          <>
            <div className={css.costLine}><span>Ab Beziehung {DIPLOMACY.allianceRelation}</span><CostList cost={allianceCost(state, id)} have={state.resources} /></div>
            <ActionButton variant="gold" icon="ui:alliance" blocker={allianceBlocker(state, id)} onClick={() => act((s) => formAlliance(s, id), { sound: 'quest' })}>Bündnis schließen</ActionButton>
          </>
        )}
        {k.alliance && <p className={css.muted}>Es endet, wenn die Beziehung unter {DIPLOMACY.allianceBreak} fällt.</p>}
      </div>
    </Leaf>
  );
}

function Envoys({ def, state }: { def: KingdomDef; state: GameState }) {
  const k = state.kingdoms[def.id];
  if (k.conflict) return null;
  return (
    <Leaf title="Gesandte" icon="ui:chat" aside={`${activeMissions(state)} von ${missionSlots(state)} unterwegs`}>
      {k.mission ? <MissionProgress mission={k.mission} /> : MISSIONS.filter((m) => m.id !== 'mediation').map((m) => (
        <div key={m.id} className={css.offer}>
          <p><b>{m.name}</b> {m.description}</p>
          <div className={css.costLine}><span>{duration(m.duration)}<br /><small>Beziehung {points(missionGain(state, m.id))}</small></span><CostList cost={missionCost(state, m.id)} have={state.resources} /></div>
          <ActionButton icon={m.id === 'envoy' ? 'ui:chat' : 'happy:entertainment'} blocker={missionBlocker(state, def.id, m.id)} onClick={() => act((s) => startMission(s, def.id, m.id), { sound: 'place' })}>{m.id === 'envoy' ? 'Gesandte schicken' : 'Fest ausrichten'}</ActionButton>
        </div>
      ))}
    </Leaf>
  );
}

const SIZE_NAMES = ['Klein', 'Angemessen', 'Großzügig'];

function Gifts({ def, state }: { def: KingdomDef; state: GameState }) {
  const { id } = def, k = state.kingdoms[id];
  const [res, setRes] = useState<ResourceId>(() => def.likes.find((r) => state.resources[r] >= 1) ?? 'gold');
  const [size, setSize] = useState(1);
  const [more, setMore] = useState(false);
  const wait = k.giftReadyAt - state.time;
  const sizes = giftSizes(state, res), amount = sizes[Math.min(size, sizes.length - 1)] ?? 1, preview = previewGift(state, id, res, amount);
  const others = RESOURCE_IDS.filter((r) => r !== 'gold' && !def.likes.includes(r) && state.resources[r] >= 1);
  const tooSmall = preview.gain < Math.min(GIFT.minGain, 100 - k.relation) ? 'So ein kümmerliches Geschenk wäre eine Beleidigung' : null;
  const blocker = giftBlocker(state, id) ?? (canAfford(state, { [res]: amount }) ? tooSmall : missingText(state, { [res]: amount }));
  const good = (r: ResourceId) => (
    <button key={r} type="button" className={css.good} aria-pressed={r === res} aria-label={`${RESOURCE_MAP[r].name}, Bestand ${long(state.resources[r])}${def.likes.includes(r) ? ', besonders geschätzt' : ''}`} onClick={() => setRes(r)}>
      <Icon name={`res:${r}`} size={32} /><span>{short(state.resources[r])}</span>
      {def.likes.includes(r) && <i className={css.goodLiked}><Icon name="ui:happy" size={16} /></i>}
    </button>
  );
  return (
    <Leaf title="Geschenk" icon="ui:gift" aside={wait > 0 ? `wieder in ${duration(wait)}` : undefined}>
      <p>Besonders geschätzt: {def.likes.map((r) => RESOURCE_MAP[r].name).join(', ')}.</p>
      <div className={css.goodsPick} role="group" aria-label="Ware wählen">
        {[...def.likes, 'gold' as const].map(good)}
        {more && others.map(good)}
      </div>
      {others.length > 0 && <Button small icon={more ? 'ui:minus' : 'ui:plus'} aria-expanded={more} onClick={() => { setMore(!more); if (more && !def.likes.includes(res)) setRes('gold'); }}>{more ? 'Weniger Waren' : 'Andere Ware'}</Button>}
      <div className={css.sizes} role="group" aria-label="Größe des Geschenks">
        {sizes.map((n, i) => (
          <button key={n} type="button" className={css.size} aria-pressed={n === amount} data-short={state.resources[res] < n} onClick={() => setSize(i)}>
            <span>{SIZE_NAMES[i]}</span><b>{short(n)}</b><small>{points(previewGift(state, id, res, n).gain)}</small>
          </button>
        ))}
      </div>
      <p className={css.giftLine}><Icon name={`res:${res}`} size={24} />{long(amount)} {RESOURCE_MAP[res].name}<b className="k-good">{points(preview.gain)} Beziehung</b></p>
      <ActionButton variant="primary" icon="ui:gift" blocker={blocker} onClick={() => act((s) => sendGift(s, id, res, amount), { sound: 'coins' })}>Geschenk überreichen</ActionButton>
    </Leaf>
  );
}
