import { DIPLOMACY } from '../../game/data/balance-diplomacy';
import { AGES } from '../../game/data/ages';
import { KINGDOM_IDS, KINGDOM_MAP } from '../../game/data/kingdoms';
import { buildBlocker } from '../../game/systems/buildings';
import { activeConflict, activeMissions, diplomacyUnlocked, discoveryHints, hasEmbassy, missionSlots } from '../../game/systems/diplomacy';
import type { GameState, KingdomId } from '../../game/types';
import { beginBuild, openSheet } from '../../store';
import { ActionButton, Icon, Illustration, Pill, Section } from '../kit';
import { SceneArt } from './art';
import { ConflictPanel, MissionProgress, RelationMeter } from './diplomacy-parts';
import { Leaf, NeedList } from './parts';
import { bandTone } from './queries';
import css from './map.module.css';

export function DiplomacyTab({ state }: { state: GameState }) {
  const open = diplomacyUnlocked(state), conflict = activeConflict(state);
  const met = KINGDOM_IDS.filter((id) => state.kingdoms[id].discovered), strangers = KINGDOM_IDS.filter((id) => !state.kingdoms[id].discovered);
  return (
    <>
      {!open && <Closed state={state} />}
      {conflict && <ConflictPanel state={state} id={conflict} />}
      {met.length > 0 && (
        <Section title="Bekannte Höfe" icon="ui:crown" aside={open ? `Gesandte ${activeMissions(state)}/${missionSlots(state)}` : undefined}>
          {met.map((id) => <Court key={id} id={id} state={state} />)}
        </Section>
      )}
      {strangers.length > 0 && (
        <Section title={met.length > 0 ? 'Noch ohne Kontakt' : 'Reiche jenseits der Grenze'} icon="ui:chat">
          <ul>
            {strangers.map((id) => (
              <li key={id}>
                <button type="button" className={css.row} onClick={() => openSheet('kingdom', { kingdom: id })}>
                  <span className={css.crestDim}><Icon name={`crest:${id}`} size={48} /></span>
                  <span className={css.rowText}><b>{KINGDOM_MAP[id].name}</b><span>{discoveryHints(state, id)[0] ?? 'Gesandte sind schon auf dem Weg zu dir'}</span></span>
                  <Icon name="ui:lock" size={20} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function Closed({ state }: { state: GameState }) {
  const ready = state.age >= DIPLOMACY.minAge;
  return (
    <>
      <div className={css.opening}><Illustration id="diplomacy" /></div>
      <Leaf title="Fremde Höfe warten auf ein Zeichen" icon="ui:treaty">
        <p>Mit einer Botschaft empfängst du Gesandte, schließt Handelsverträge und Bündnisse und legst Streit bei, bevor Schwerter sprechen.</p>
        <NeedList list={[{ text: `Zeitalter: ${AGES[DIPLOMACY.minAge]?.name}`, met: ready }, { text: 'Botschaft gebaut', met: hasEmbassy(state) }]} />
        {ready && !hasEmbassy(state) && (state.buildings.some((b) => b.type === 'embassy')
          ? <Pill icon="ui:hammer">Die Botschaft wird gerade gebaut</Pill>
          : <ActionButton variant="primary" icon="building:embassy" blocker={buildBlocker(state, 'embassy')} onClick={() => beginBuild('embassy')}>Botschaft bauen</ActionButton>)}
      </Leaf>
    </>
  );
}

/** Ein bekanntes Reich als Hofansicht mit Banner. */
function Court({ id, state }: { id: KingdomId; state: GameState }) {
  const def = KINGDOM_MAP[id], k = state.kingdoms[id];
  return (
    <button type="button" className={css.court} style={{ '--crest': bandTone(def.crest.bg) } as React.CSSProperties} onClick={() => openSheet('kingdom', { kingdom: id })} aria-label={`${def.name}, ${def.ruler}`}>
      <SceneArt scene={`court:${id}`} className={css.courtArt} />
      <span className={css.courtName}><Icon name={`crest:${id}`} size={48} /><span><b>{def.name}</b>{def.ruler}</span></span>
      <span className={css.courtBody}>
        <RelationMeter relation={k.relation} />
        <span className={css.pills}>
          {k.conflict && <Pill tone="bad" icon="ui:warning">Fordert Tribut</Pill>}
          {k.alliance ? <Pill tone="gold" icon="ui:alliance">Bündnis</Pill> : k.treaty ? <Pill tone="good" icon="ui:treaty">Handelsvertrag</Pill> : <Pill>{def.temperament}</Pill>}
        </span>
        {k.mission && <MissionProgress mission={k.mission} />}
      </span>
    </button>
  );
}
