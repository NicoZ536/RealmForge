import { EVENT_MAP } from '../../game/data/events';
import { BUILDING_MAP } from '../../game/data/buildings';
import { KINGDOM_MAP } from '../../game/data/kingdoms';
import { derived } from '../../game/engine/derived';
import { constructionQueue, helpBuild } from '../../game/systems/buildings';
import { activeConflict } from '../../game/systems/diplomacy';
import { raidForecast } from '../../game/systems/military';
import { act, goto, openEvent, openSheet, useGame } from '../../store';
import { duration } from '../../utils/format';
import { Button, Icon } from '../kit';
import { stage } from './stage';
import css from './kingdom.module.css';

/** Höhe, die Kopfzeile, Band, Sammelleiste und Reiter belegen, sowie Platzbedarf je Eintrag (px). */
const TAKEN = 404, ENTRY = 60, OPENED = 50;

/** So viele Baustellen passen zwischen Aufgabenband und Sammelleiste; mindestens eine, höchstens drei. */
const roomFor = (alerts: number, opened: boolean): number =>
  Math.max(1, Math.min(3, Math.floor((window.innerHeight - TAKEN - alerts * ENTRY - (opened ? OPENED : 0)) / ENTRY)));

function help(uid: number): void {
  if (!act((s) => helpBuild(s, uid), { save: false, sound: 'gather_wood' }).ok) return;
  const at = stage.scene?.screenOf(uid);
  if (!at) return;
  stage.scene?.spawnFloat('−1 s', at, 'info');
  stage.scene?.burst('dust', at);
}

/** Linke Leiste: Was gerade eine Entscheidung braucht, darunter die laufenden Baustellen. */
export function WorkList({ pinned, onShow }: { pinned: number | null; onShow: (uid: number) => void }) {
  const state = useGame();
  const queue = constructionQueue(state);
  const slots = derived(state).builderSlots;
  const event = state.events.pending[0];
  const raid = raidForecast(state);
  const enemy = activeConflict(state);
  const conflict = enemy && state.kingdoms[enemy].conflict;
  // Die aufgeklappte Baustelle bleibt sichtbar, auch wenn sie weiter hinten in der Schlange steht.
  const opened = queue.find((b) => b.uid === pinned);
  const room = roomFor(Number(event !== undefined) + Number(enemy !== null) + Number(raid.warned), opened !== undefined);
  const first = queue.slice(0, room);
  const shown = !opened || first.includes(opened) ? first : [...first.slice(0, room - 1), opened];

  return (
    <div className={css.left}>
      {event && (
        <button type="button" className={css.chip} data-tone="gold" data-testid="event-chip" onClick={() => openEvent(event.uid)}>
          <Icon name="ui:event" size={28} className={css.ring!} />
          <span>{EVENT_MAP[event.event]?.name ?? 'Ereignis'}{state.events.pending.length > 1 && <small>und {state.events.pending.length - 1} weitere</small>}</span>
        </button>
      )}
      {enemy && conflict && (
        <button type="button" className={css.chip} data-tone="red" onClick={() => openSheet('kingdom', { kingdom: enemy })}>
          <Icon name="ui:warning" size={28} />
          <span>{KINGDOM_MAP[enemy].name} droht<small>Frist {duration(conflict.deadline - state.time)}</small></span>
        </button>
      )}
      {raid.warned && (
        <button type="button" className={css.chip} data-tone="red" data-testid="raid-chip" onClick={() => goto('military')}>
          <Icon name="ui:shield" size={28} />
          <span>Überfall droht<small>in {duration(raid.secondsLeft)}</small></span>
        </button>
      )}
      {shown.map((b) => {
        const waiting = queue.indexOf(b) >= slots;
        const open = b.uid === pinned;
        const def = BUILDING_MAP[b.type];
        const share = b.buildTotal > 0 ? 1 - b.buildLeft / b.buildTotal : 0;
        return (
          <div key={b.uid} className={css.site} data-open={open}>
            <button type="button" className={css.siteHead} data-testid="site-chip" aria-expanded={open}
              aria-label={`${def.name}, ${waiting ? 'wartet auf einen Bautrupp' : `noch ${duration(b.buildLeft)}`}`}
              onClick={() => (b.region ? openSheet('building', { uid: b.uid }) : onShow(b.uid))}>
              <Icon name={`building:${b.type}`} size={32} />
              <span>
                {open && <b>{def.name}</b>}
                <span className={css.siteTime}><Icon name={waiting ? 'ui:time' : 'ui:hammer'} size={16} />{waiting ? 'wartet' : duration(b.buildLeft)}</span>
              </span>
            </button>
            <span className={css.siteBar} aria-hidden><i style={{ transform: `scaleX(${share})` }} /></span>
            {open && (
              <div className={css.siteTools}>
                {!waiting && <Button small variant="primary" icon="ui:hammer" data-testid="site-help" onPointerDown={(e) => { if (e.button === 0) help(b.uid); }} onClick={(e) => { if (e.detail === 0) help(b.uid); }}>Mithelfen</Button>}
                <Button small variant="wood" onClick={() => openSheet('building', { uid: b.uid })}>Details</Button>
              </div>
            )}
          </div>
        );
      })}
      {queue.length > shown.length && <span className={css.more}>+{queue.length - shown.length} in der Schlange</span>}
    </div>
  );
}
