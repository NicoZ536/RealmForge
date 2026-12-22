import { useEffect, useRef } from 'react';
import { AGES } from '../../game/data/ages';
import { GATHER } from '../../game/data/balance';
import { GATHERS } from '../../game/data/gathering';
import { RESOURCE_MAP } from '../../game/data/resources';
import { mod } from '../../game/engine/derived';
import { canAfford, freeSpace, missingText } from '../../game/engine/resources';
import { critChance, critPower, gather, gatherPower, isRushing, toolCost, upgradeTool } from '../../game/systems/gathering';
import type { GatherId } from '../../game/types';
import { act, toast, useGame } from '../../store';
import { duration, fine, percent, short } from '../../utils/format';
import { ActionButton, CostList, Icon, Pill, Section, Sheet } from '../kit';
import { kick } from '../kingdom/stage';
import { useRawTouch } from '../kingdom/useRawTouch';
import css from '../kingdom/gather.module.css';
import type { SheetProps } from '../shell/SheetHost';

/** Sammeln im Blatt selbst: Die Zahl steigt aus der Taste auf. */
function strike(id: GatherId, button: HTMLElement): void {
  const result = act((s) => gather(s, id), { save: false, silent: true });
  if (!result.ok) return void toast(result.error, { tone: 'bad' });
  const { amount, crit } = result.value;
  kick(button.querySelector('img'), crit);
  if (typeof button.animate !== 'function') return;
  const note = document.createElement('i');
  note.textContent = `+${short(amount)}`;
  note.dataset.crit = String(crit);
  button.append(note);
  note.animate([{ transform: 'translate(-50%, 0)', opacity: 1 }, { transform: 'translate(-50%, -34px)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%, -40px)', opacity: 0 }], { duration: 650, easing: 'ease-out' }).onfinish = () => note.remove();
}

export function GatherSheet({ id, onClose }: SheetProps<'gather'>) {
  const state = useGame();
  const list = useRawTouch<HTMLDivElement>();
  const wanted = useRef<HTMLElement>(null);
  useEffect(() => { wanted.current?.scrollIntoView?.({ block: 'center' }); }, []);
  const rushing = isRushing(state);
  const rushTime = GATHER.rushDuration * (1 + mod(state, 'gather.rush'));
  const counters = state.counters;
  const total = (key: string) => counters[key] ?? 0;
  const taps = Math.ceil(100 / (GATHER.zealPerTap * (1 + mod(state, 'gather.rush'))));

  return (
    <Sheet title="Werkzeuge" sub="Bessere Werkzeuge, mehr Ertrag je Handgriff" lead={<Icon name="ui:builder" size={36} />} onClose={onClose}>
      <div className={css.luck}>
        <div><Icon name="ui:sparkle" size={32} /><span><b>{percent(critChance(state))} Glückstreffer</b>bringen das {critPower(state).toLocaleString('de-DE', { maximumFractionDigits: 1 })}-Fache</span></div>
        <div data-on={rushing}><Icon name="ui:cheer" size={32} /><span><b>{rushing ? `Fleißrausch, noch ${duration(state.gather.rushUntil - state.time)}` : 'Fleißrausch'}</b>{rushing ? `Doppelter Ertrag auf alles` : `Rund ${taps} schnelle Handgriffe, dann ${duration(rushTime)} doppelter Ertrag`}</span></div>
      </div>
      <div className={css.tools} ref={list}>
        {GATHERS.map((g) => {
          const level = state.gather.tools[g.id];
          const name = RESOURCE_MAP[g.resource].name;
          if (state.age < g.age) {
            return <div key={g.id} className={css.tool} data-locked><span className={css.shadow}><Icon name={`gather:${g.id}`} size={48} /></span><div><h3>{g.tool}</h3><p><Icon name="ui:lock" size={20} /> Ab Zeitalter „{AGES[g.age]!.name}“</p></div></div>;
          }
          const cost = toolCost(state, g.id);
          const master = level >= GATHER.maxTool;
          const full = freeSpace(state, g.resource) <= 0;
          return (
            <article key={g.id} className={css.tool} data-wanted={id === g.id} ref={id === g.id ? wanted : undefined} data-testid={`tool-${g.id}`}>
              <button type="button" data-raw className={css.hit} aria-label={`${g.name}${full ? ', Lager voll' : ''}`}
                onPointerDown={(e) => { if (e.button === 0) strike(g.id, e.currentTarget); }} onClick={(e) => { if (e.detail === 0) strike(g.id, e.currentTarget); }}>
                <Icon name={`gather:${g.id}`} size={48} /><span>{full ? 'Lager voll' : g.verb}</span>
              </button>
              <div className={css.about}>
                <h3>{g.tool}<Pill tone={master ? 'gold' : 'dark'}>Stufe {level}</Pill></h3>
                <p className={css.yield}><Icon name={`res:${g.resource}`} size={24} title={name} /><b>{fine(gatherPower(state, g.id))}</b>
                  {!master && <><Icon name="ui:arrow-right" size={16} /><b data-next>{fine(gatherPower(state, g.id, level + 1))}</b></>}<span>je Griff</span></p>
                {!master && <CostList cost={cost} have={state.resources} />}
              </div>
              {master ? <p className={css.master}><Icon name="ui:crown" size={20} />Meisterwerkzeug</p>
                : <ActionButton variant="primary" small icon="ui:upgrade" blocker={canAfford(state, cost) ? null : missingText(state, cost)} data-testid={`improve-${g.id}`}
                  onClick={() => act((s) => upgradeTool(s, g.id), { sound: 'upgrade' })}>{g.tool} verbessern</ActionButton>}
            </article>
          );
        })}
      </div>
      <Section title="Mit eigenen Händen" icon="ui:trophy">
        {total('taps') === 0 ? <p className={css.none}>Noch hast du nichts von Hand gesammelt. Tippe auf ein Werkzeug, um anzufangen.</p> : (
          <>
            <p className={css.sum}><b>{short(total('taps'))}</b> Handgriffe und <b>{short(total('rushes'))}</b> {total('rushes') === 1 ? 'Fleißrausch' : 'Fleißräusche'}</p>
            <ul className={css.gathered}>{GATHERS.filter((g) => total(`gathered.${g.id}`) > 0).map((g) => <li key={g.id}><Icon name={`res:${g.resource}`} size={28} title={RESOURCE_MAP[g.resource].name} /><b>{short(total(`gathered.${g.id}`))}</b></li>)}</ul>
          </>
        )}
      </Section>
    </Sheet>
  );
}
