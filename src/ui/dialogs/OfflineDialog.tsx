import { useState, type ReactNode } from 'react';
import { BUILDING_MAP } from '../../game/data/buildings';
import { EVENT_MAP } from '../../game/data/events';
import { RESOURCE_MAP } from '../../game/data/resources';
import { TECH_MAP } from '../../game/data/techs';
import { offlineCapSeconds } from '../../game/engine/simulate';
import type { GotoTarget, ResourceId } from '../../game/types';
import { closeAllSheets, goto, openEvent, useGame } from '../../store';
import { hasIcon } from '../../gfx/icons';
import { duration, short } from '../../utils/format';
import { Button, Dialog, Icon, Illustration } from '../kit';
import { BuildingSprite } from '../kingdom/BuildingSprite';
import { TECH_ICON } from '../research/icons';
import css from '../menu/dialogs.module.css';
import type { DialogProps } from '../shell/DialogHost';

const FEW_GOODS = 6;
const FEW_ROWS = 4;

/** Bericht nach der Rückkehr: erst der Ertrag, dann was fertig wurde, dann was auf den Spieler wartet. */
export function OfflineDialog({ report, onClose }: DialogProps<'offline'>) {
  const state = useGame();
  const cap = offlineCapSeconds(state);
  const { buildings, research, level, population, happiness, storageFull } = report;
  // Bruchteile einer Ware sind keine Zeile wert.
  const gains = report.gains.filter((g) => g.amount >= 1), losses = report.losses.filter((g) => g.amount >= 1);
  const events = report.events.filter((e) => state.events.pending.some((p) => p.uid === e.uid));
  const battles = report.battles.flatMap((id) => state.military.reports.find((r) => r.id === id) ?? []);
  const moodFrom = Math.round(happiness.from), moodTo = Math.round(happiness.to);
  const changes = [
    { icon: 'ui:population', label: 'Bewohner', from: population.from, to: population.to },
    { icon: 'ui:happiness', label: 'Zufriedenheit', from: moodFrom, to: moodTo },
    { icon: 'ui:level', label: 'Level', from: level.from, to: level.to },
  ].filter((c) => Math.floor(c.from) !== Math.floor(c.to));
  const visit = (target: GotoTarget): void => { onClose(); closeAllSheets(); goto(target); };
  const talents = level.to > level.from && state.talentPoints > 0;
  const quiet = gains.length + losses.length + buildings.length + research.length + events.length + battles.length + report.questsReady.length === 0;

  return (
    <Dialog title={`Willkommen zurück, ${state.rulerName}`} onClose={onClose}
      hero={<div className={`${css.hero} ${css.night}`}><Illustration id="feast" /><p className={css.away}>Du warst <b>{duration(report.away)}</b> fort</p></div>}
      footer={<Button variant="primary" block onClick={onClose} data-testid="offline-close">Weiter regieren</Button>}>
      <p className={css.cap} data-capped={report.capped}>
        <Icon name={report.capped ? 'ui:warning' : 'ui:offline'} size={24} />
        <span>{report.capped
          ? `Dein Reich hat ${duration(report.seconds)} gearbeitet. Mehr als ${duration(cap)} schafft es ohne dich nicht.`
          : `Dein Reich hat die ganze Zeit gearbeitet. Ohne dich schafft es bis zu ${duration(cap)}.`}</span>
      </p>

      {quiet && <p className={css.lead} style={{ marginTop: 12 }}>Es blieb ruhig. Mit Betrieben und Arbeitern füllen sich deine Lager auch, wenn du fort bist.</p>}
      {gains.length > 0 && <Goods title="Eingelagert" icon="ui:storage" list={gains} full={storageFull} />}
      {losses.length > 0 && <Goods title="Verbraucht" icon="ui:minus" list={losses} loss />}
      {storageFull.length > 0 && (
        <div className={css.row}>
          <Icon name="ui:warning" size={32} />
          <span><b>{storageFull.length === 1 ? 'Ein Lager ist voll' : `${storageFull.length} Lager sind voll`}</b>{names(storageFull)}</span>
          <Button small onClick={() => visit('economy')}>Ansehen</Button>
        </div>
      )}
      {changes.length > 0 && (
        <div className={css.changes}>
          {changes.map((c) => <div key={c.label} className={css.change}><Icon name={c.icon} size={24} /><b>{short(Math.floor(c.from))} → {short(Math.floor(c.to))}</b><small>{c.label}</small></div>)}
        </div>
      )}

      {buildings.length > 0 && (
        <Group title="Fertig gebaut" icon="ui:hammer">
          {buildings.map((b) => (
            <li key={b.uid} className={css.row}>
              <span className={css.plate} style={{ flex: 'none' }}><BuildingSprite type={b.type} level={b.level} uid={b.uid} width={52} height={44} /></span>
              <span><b>{BUILDING_MAP[b.type].name}</b>{b.isNew && b.level === 1 ? 'Neu errichtet' : `Ausgebaut auf Stufe ${b.level}`}</span>
            </li>
          ))}
        </Group>
      )}
      {research.length > 0 && (
        <Group title="Erforscht" icon="nav:research">
          {research.map((id) => <li key={id} className={css.row}><Icon name={TECH_ICON[id] ?? 'nav:research'} size={32} /><span><b>{TECH_MAP[id]?.name ?? 'Neue Erkenntnis'}</b></span></li>)}
        </Group>
      )}
      {(events.length > 0 || report.questsReady.length > 0 || talents) && (
        <Group title="Wartet auf dich" icon="ui:quest">
          {events.map((e) => (
            <li key={e.uid} className={css.row}>
              <Icon name="ui:event" size={32} /><span><b>{EVENT_MAP[e.event]?.name ?? 'Ereignis'}</b>Ereignis</span>
              <Button small variant="primary" onClick={() => { openEvent(e.uid); onClose(); }}>Entscheiden</Button>
            </li>
          ))}
          {talents && (
            <li className={css.row}>
              <Icon name="ui:star" size={32} /><span><b>{state.talentPoints === 1 ? 'Ein Talentpunkt' : `${state.talentPoints} Talentpunkte`}</b>Level {level.to} erreicht</span>
              <Button small variant="gold" onClick={() => visit('talents')}>Wählen</Button>
            </li>
          )}
          {report.questsReady.length > 0 && (
            <li className={css.row}>
              <Icon name="ui:gift" size={32} /><span><b>{report.questsReady.length === 1 ? 'Eine Belohnung' : `${report.questsReady.length} Belohnungen`}</b>Aufgaben erfüllt</span>
              <Button small variant="gold" onClick={() => visit('quests')}>Abholen</Button>
            </li>
          )}
        </Group>
      )}
      {battles.length > 0 && (
        <Group title="Kämpfe" icon="ui:sword">
          {battles.map((b) => <li key={b.id} className={css.row}><Icon name={b.victory ? 'ui:trophy' : 'ui:warning'} size={32} /><span><b>{b.title}</b>{b.victory ? 'Gewonnen' : 'Verloren'} · Kampfkraft {short(b.ourPower)} gegen {short(b.enemyPower)}</span></li>)}
        </Group>
      )}
      {report.notices.length > 0 && (
        <Group title="Außerdem" icon="ui:scroll">
          {report.notices.map((n) => <li key={n.text} className={css.row}><Icon name={n.icon && hasIcon(n.icon) ? n.icon : 'ui:scroll'} size={24} /><span>{n.text}</span></li>)}
        </Group>
      )}
    </Dialog>
  );
}

const names = (list: readonly ResourceId[]): string => {
  const shown = list.slice(0, 4).map((r) => RESOURCE_MAP[r].name).join(', ');
  return list.length > 4 ? `${shown} und ${list.length - 4} weitere` : shown;
};

function Goods({ title, icon, list, full = [], loss = false }: { title: string; icon: string; list: readonly { res: ResourceId; amount: number }[]; full?: readonly ResourceId[]; loss?: boolean }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <h3 className={css.heading}><Icon name={icon} size={24} />{title}</h3>
      <ul className={css.goods}>
        {(all ? list : list.slice(0, FEW_GOODS)).map((g) => (
          <li key={g.res} className={css.good} data-loss={loss}>
            <Icon name={`res:${g.res}`} size={32} /><b>{loss ? '−' : '+'}{short(g.amount)}</b>
            <small>{RESOURCE_MAP[g.res].name}{full.includes(g.res) && ' · voll'}</small>
          </li>
        ))}
      </ul>
      {!all && list.length > FEW_GOODS && <Button small block onClick={() => setAll(true)}>{list.length - FEW_GOODS} weitere zeigen</Button>}
    </>
  );
}

function Group({ title, icon, children }: { title: string; icon: string; children: ReactNode[] | ReactNode }) {
  const [all, setAll] = useState(false);
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <>
      <h3 className={css.heading}><Icon name={icon} size={24} />{title}</h3>
      <ul className={css.rows}>{all ? rows : rows.slice(0, FEW_ROWS)}</ul>
      {!all && rows.length > FEW_ROWS && <Button small block onClick={() => setAll(true)}>{rows.length - FEW_ROWS} weitere zeigen</Button>}
    </>
  );
}
