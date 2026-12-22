import { useRef } from 'react';
import { GATHER } from '../../game/data/balance';
import { GATHERS } from '../../game/data/gathering';
import { RESOURCE_MAP } from '../../game/data/resources';
import { derived, mod } from '../../game/engine/derived';
import { canAfford, freeSpace } from '../../game/engine/resources';
import { constructionQueue } from '../../game/systems/buildings';
import { gatherPower, isRushing, toolCost } from '../../game/systems/gathering';
import { mainQuest } from '../../game/systems/quests';
import type { GatherId } from '../../game/types';
import { openSheet, useGame } from '../../store';
import { fine } from '../../utils/format';
import { Button, Icon } from '../kit';
import { questGather } from './logic';
import { gatherAt, kick, stage } from './stage';
import { useRawTouch } from './useRawTouch';
import css from './kingdom.module.css';

/** Kurzform der Ware auf der Taste. */
const NAMES: Partial<Record<GatherId, string>> = { food: 'Beeren', fiber: 'Flachs' };

/** Handgriff über eine Taste: Zahl und Splitter steigen über der Leiste auf, wo weder Finger noch Knöpfe sie verdecken. */
function strike(id: GatherId, button: HTMLElement, deck: HTMLElement | null): void {
  const canvas = document.querySelector('canvas');
  const box = canvas?.getBoundingClientRect(), own = button.getBoundingClientRect(), edge = deck?.getBoundingClientRect() ?? own;
  const result = gatherAt(id, { x: own.left + own.width / 2 - (box?.left ?? 0), y: edge.top - (box?.top ?? 0) - 6 }, stage.scene !== null);
  kick(button.querySelector('img'), result.ok && result.value.crit);
}

/** Sammeltasten mit Eiferleiste sowie die Zugänge zu Baumenü und Werkzeugen. */
export function GatherDock() {
  const state = useGame();
  const shelf = useRawTouch<HTMLDivElement>();
  const deck = useRef<HTMLDivElement>(null);
  const rushing = isRushing(state);
  const rushLeft = state.gather.rushUntil - state.time;
  const wanted = questGather(state);
  const list = GATHERS.filter((g) => g.age <= state.age);
  const slots = derived(state).builderSlots, busy = constructionQueue(state).length;
  const free = Math.max(0, slots - busy);
  const better = list.some((g) => state.gather.tools[g.id] < GATHER.maxTool && canAfford(state, toolCost(state, g.id)));
  const goal = mainQuest(state)?.def.goto;
  const zeal = rushing ? Math.min(1, rushLeft / (GATHER.rushDuration * (1 + mod(state, 'gather.rush')))) : state.gather.zeal / 100;

  return (
    <>
      <div ref={deck} className={css.deck}>
        <Button variant="wood" className={css.tools} onClick={() => openSheet('gather', {})} aria-label={better ? 'Werkzeuge, Verbesserung möglich' : 'Werkzeuge'} data-testid="tools-button">
          <Icon name="ui:builder" size={28} />
          {better && <span className={css.plus} aria-hidden><Icon name="ui:up" size={20} /></span>}
        </Button>
        <div className={css.zeal} data-rush={rushing} data-idle={!rushing && state.gather.zeal < 1} role="progressbar" aria-label={rushing ? 'Fleißrausch' : 'Eifer'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(zeal * 100)}>
          <span className={css.zealText}>{rushing ? `Fleißrausch ×${GATHER.rushMultiplier}` : 'Eifer'}</span>
          <span className={css.zealBar}><i style={{ transform: `scaleX(${zeal})` }} /></span>
        </div>
        <Button variant="primary" className={css.build} icon="ui:hammer" onClick={() => openSheet('build', {})} data-hint={goal === 'build' && !wanted && busy === 0} data-testid="build-button"
          sub={free > 0 ? `${free} ${free === 1 ? 'Trupp' : 'Trupps'} frei` : slots === 1 ? 'Trupp beschäftigt' : 'Trupps beschäftigt'}>Bauen</Button>
      </div>
      <div ref={shelf} className={css.shelf} data-rush={rushing} style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }} role="group" aria-label="Von Hand sammeln">
        {list.map((g) => {
          const full = freeSpace(state, g.resource) <= 0;
          const power = gatherPower(state, g.id);
          return (
            <button key={g.id} type="button" data-raw className={css.gather} data-full={full} data-hint={wanted === g.id} data-testid={`gather-${g.id}`}
              aria-label={full ? `${g.name}: Lager voll` : `${g.name}: ${fine(power)} ${RESOURCE_MAP[g.resource].name} je Handgriff`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                strike(g.id, e.currentTarget, deck.current);
              }}
              // Tastatur und Screenreader lösen nur click ohne Zeigerereignis aus.
              onClick={(e) => { if (e.detail === 0) strike(g.id, e.currentTarget, deck.current); }}>
              <Icon name={`gather:${g.id}`} size={36} />
              <b>{full ? 'voll' : `+${fine(power)}`}</b>
              <span>{NAMES[g.id] ?? RESOURCE_MAP[g.resource].name}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
