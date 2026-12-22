import { memo, useState } from 'react';
import { mod } from '../../game/engine/derived';
import { computeRates } from '../../game/engine/rates';
import { assignFree, freeCitizens, optimizeWorkers, setAutoAssign, setWorkers } from '../../game/systems/population';
import type { BuildingTypeId, GameState, Priority, ProfessionId } from '../../game/types';
import { act, confirm, goto, openSheet, toast } from '../../store';
import { long, short } from '../../utils/format';
import { ActionButton, Button, Empty, Icon, Pill, ProgressBar, Toggle } from '../kit';
import { Figure, FigureRow } from './Figure';
import { people } from './insight';
import s from './population.module.css';
import { byNeed, dismissAll, groups, keepOrder, mainOutputs, staffAll, workplaces, yieldOf, type Group, type Grouping, type Workplace } from './workplaces';
import { WorkStepper } from './WorkStepper';

const VIEWS: readonly { id: Grouping; label: string }[] = [{ id: 'open', label: 'Offene' }, { id: 'profession', label: 'Berufe' }, { id: 'category', label: 'Gebäude' }];

const assign = (uid: number, next: number): void => { act((state) => setWorkers(state, uid, next), { sound: 'tap' }); };
const jobs = (n: number): string => (n === 1 ? '1 Stelle' : `${long(n)} Stellen`);

export function WorkersTab({ state }: { state: GameState }) {
  const list = workplaces(state);
  const free = freeCitizens(state);
  const slots = list.reduce((sum, p) => sum + p.slots, 0);
  const staffed = list.reduce((sum, p) => sum + p.workers, 0);
  const open = list.reduce((sum, p) => sum + p.open, 0);
  const auto = state.population.autoAssign;
  const autoLocked = mod(state, 'feature.autoAssign') <= 0;

  const [view, setView] = useState<Grouping>(() => (open > 0 ? 'open' : 'profession'));
  const [round, setRound] = useState(0);
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>({});
  // Reihenfolge beim Betreten einer Ansicht festhalten: Zeilen springen nicht unter dem Finger weg, wenn sich Stellen füllen.
  const key = `${view}|${round}`;
  const fresh = () => [...(view === 'open' ? list.filter((p) => p.open > 0) : list)].sort(byNeed).map((p) => p.uid);
  const [frozen, setFrozen] = useState(() => ({ key, order: fresh() }));
  let { order } = frozen;
  if (frozen.key !== key) {
    order = fresh();
    setFrozen({ key, order });
  }
  const sorted = keepOrder(list, order);
  const known = new Set(order);
  const outputs = mainOutputs(computeRates(state));
  const row = (p: Workplace) => {
    const y = yieldOf(state, p.uid, outputs);
    return (
      <WorkRow key={p.uid} uid={p.uid} type={p.type} name={p.name} level={p.level} region={p.region} profession={p.profession} workers={p.workers} slots={p.slots}
        paused={p.paused} priority={p.priority} canAdd={free > 0} icon={y?.icon ?? null} text={y?.text ?? null} verdict={y?.verdict ?? 'off'} />
    );
  };

  const distribute = () => {
    const result = act((st) => ({ ok: true, value: assignFree(st) }), { sound: 'place' });
    if (result.ok) toast(`${people(result.value)} ${result.value === 1 ? 'hat' : 'haben'} Arbeit gefunden`, { tone: 'good', icon: 'ui:population' });
    setRound(round + 1);
  };
  const optimize = async () => {
    const yes = await confirm({
      title: 'Alle neu verteilen?', icon: 'ui:population', confirm: 'Neu verteilen',
      text: 'Alle Arbeiter verlassen ihren Posten und werden nach der Priorität der Gebäude neu eingeteilt. Deine bisherige Verteilung geht verloren.',
    });
    if (!yes) return;
    const result = act(optimizeWorkers, { sound: 'place' });
    if (result.ok) toast(`${people(result.value)} neu eingeteilt`, { tone: 'good', icon: 'ui:population' });
    setRound((r) => r + 1);
  };

  if (list.length === 0) {
    return (
      <div className={s.nobody}>
        <div>{(['citizen', 'citizen2', 'child'] as const).slice(0, Math.max(1, free)).map((kind) => <Figure key={kind} kind={kind} scale={3} />)}</div>
        <p>Noch gibt es keinen Arbeitsplatz. Baue ein Holzfällerlager oder eine Farm, dann {free === 1 ? 'hat dein Bewohner' : `haben deine ${people(free)}`} etwas zu tun.</p>
        <Button variant="primary" icon="ui:hammer" onClick={() => openSheet('build', { category: 'production' })}>Betrieb bauen</Button>
      </div>
    );
  }

  const shown = view === 'open' ? sorted.filter((p) => known.has(p.uid) || p.open > 0) : [];
  const grouped = view === 'open' ? [] : groups(sorted, view);
  const small = list.length <= 8;
  return (
    <>
      <div className={s.board}>
        <div className={s.posts}>
          <span><b>{short(staffed)}</b> von {short(slots)} Stellen besetzt</span>
          <ProgressBar value={slots > 0 ? staffed / slots : 0} thin tone={open === 0 ? 'green' : 'gold'} />
        </div>
        <ActionButton variant="primary" icon="ui:population" onClick={distribute}
          blocker={free === 0 ? 'Alle Bewohner haben Arbeit' : open === 0 ? 'Keine offene Stelle: Baue oder erweitere Betriebe' : null}>
          {free > 0 && open > 0 ? `${people(Math.min(free, open))} einteilen` : 'Freie einteilen'}
        </ActionButton>
        <div className={s.auto}>
          <Icon name={autoLocked ? 'ui:lock' : 'prof:steward'} size={36} />
          <span><b>Vögte teilen selbst ein</b><small>{autoLocked ? 'Erforsche „Vogtei“, dann besetzen Vögte freie Stellen für dich.' : auto ? 'Freie Bewohner erhalten alle 10 Sekunden Arbeit.' : 'Du teilst deine Bewohner von Hand ein.'}</small></span>
          {autoLocked
            ? <Button small onClick={() => goto('research')}>Forschung</Button>
            : <Toggle checked={auto} label="Automatische Zuteilung" onChange={(on) => act((st) => setAutoAssign(st, on), { sound: 'tap' })} />}
        </div>
        <Button block small icon="ui:sort" onClick={() => void optimize()} disabled={staffed === 0} sub="Nach Priorität der Gebäude">Alle neu verteilen</Button>
      </div>

      <div className={s.sticky}>
        <span className={s.freeCount} data-empty={free === 0} aria-live="polite">
          <Figure kind="citizen" scale={1} ghost={free === 0} /><b>{short(free)}</b> frei
        </span>
        <span className={s.views} role="radiogroup" aria-label="Betriebe anzeigen">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" role="radio" aria-checked={view === v.id} onClick={() => setView(v.id)}>
              {v.label}{v.id === 'open' && open > 0 && <i>{short(open)}</i>}
            </button>
          ))}
        </span>
      </div>

      {view === 'open' && (shown.length > 0
        ? <ul className={s.rows}>{shown.map(row)}</ul>
        : <Empty icon="ui:check">Jede Stelle ist besetzt. {free > 0 ? `${people(free)} ${free === 1 ? 'wartet' : 'warten'} auf neue Betriebe.` : 'Gut gemacht!'}</Empty>)}
      {grouped.map((g) => {
        const expanded = toggled[g.id] ?? small;
        return (
          <section key={g.id} className={s.group}>
            <GroupHead group={g} profession={view === 'profession'} expanded={expanded} onToggle={() => setToggled((t) => ({ ...t, [g.id]: !expanded }))} />
            {expanded && (
              <>
                {g.places.length > 1 && <GroupActions group={g} free={free} />}
                <ul className={s.rows}>{g.places.map(row)}</ul>
              </>
            )}
          </section>
        );
      })}
    </>
  );
}

function GroupHead({ group: g, profession, expanded, onToggle }: { group: Group; profession: boolean; expanded: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={s.groupHead} aria-expanded={expanded} onClick={onToggle}>
      {profession ? <Figure kind={g.id as ProfessionId} scale={2} /> : <Icon name={g.icon} size={48} />}
      <span className={s.groupText}>
        <span className={s.groupName}><b>{g.name}</b>{g.open > 0 && <Pill tone="gold">{g.open} offen</Pill>}</span>
        <span>{g.places.length === 1 ? '1 Betrieb' : `${g.places.length} Betriebe`}, {g.workers} von {jobs(g.slots)}</span>
        <ProgressBar value={g.workers / g.slots} thin tone={g.open > 0 ? 'gold' : 'green'} />
      </span>
      <Icon name="ui:arrow-right" size={20} className={s.fold} />
    </button>
  );
}

function GroupActions({ group: g, free }: { group: Group; free: number }) {
  const uids = g.places.map((p) => p.uid);
  const dismiss = async () => {
    const yes = await confirm({ title: `${g.name}: alle abziehen?`, text: `${people(g.workers)} legen die Arbeit nieder. ${g.places.length} Betriebe stehen dann still.`, confirm: 'Abziehen', danger: true, icon: 'ui:warning' });
    if (yes) act((st) => dismissAll(st, uids));
  };
  return (
    <div className={s.groupActions}>
      <Button small variant="primary" disabled={g.open === 0 || free === 0} onClick={() => act((st) => staffAll(st, uids), { sound: 'place' })}>
        {g.open === 0 ? 'Alles besetzt' : free === 0 ? 'Niemand ist frei' : `${Math.min(free, g.open)} einteilen`}
      </Button>
      <Button small disabled={g.workers === 0} onClick={() => void dismiss()}>Alle abziehen</Button>
    </div>
  );
}

const WorkRow = memo(function WorkRow({ uid, type, name, level, region, profession, workers, slots, paused, priority, canAdd, icon, text, verdict }: {
  uid: number; type: BuildingTypeId; name: string; level: number; region: string | null; profession: ProfessionId; workers: number; slots: number; paused: boolean; priority: Priority; canAdd: boolean;
  icon: string | null; text: string | null; verdict: 'good' | 'bad' | 'off';
}) {
  return (
    <li className={s.work} data-state={paused ? 'paused' : workers === 0 ? 'empty' : workers < slots ? 'part' : 'full'}>
      <button type="button" className={s.workHead} onClick={() => openSheet('building', { uid })} aria-label={`${name}, Stufe ${level} öffnen`}>
        <Icon name={`building:${type}`} size={48} />
        <span className={s.workText}>
          <b>{name}</b>
          <span>Stufe {level}{region && `, ${region}`}{priority === 2 && <em> · Priorität</em>}</span>
          {text && <span className={s.yield} data-verdict={verdict}>{icon && <Icon name={icon} size={16} />}{text}</span>}
        </span>
      </button>
      <WorkStepper uid={uid} value={workers} max={slots} canAdd={canAdd} label={name} onChange={assign} />
      <FigureRow kind={profession} filled={workers} total={slots} max={14} />
    </li>
  );
});
