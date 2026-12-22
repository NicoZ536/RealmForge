import { useState } from 'react';
import { RESOURCE_MAP } from '../../game/data/resources';
import type { GameState, LogEntry } from '../../game/types';
import { useGame, type Tone } from '../../store';
import { long, short } from '../../utils/format';
import { hasIcon } from '../../gfx/icons';
import { Button, Empty, Icon, Section, Sheet, Tabs } from '../kit';
import { goodsStats, playedSeconds, statGroups, type Scope } from '../menu/stats';
import { ageName, dateText, playtime } from '../menu/text';
import styles from '../menu/log.module.css';
import type { SheetProps } from '../shell/SheetHost';

type Tab = 'log' | 'stats';
type Filter = Tone | 'all';
const FILTERS: readonly { id: Filter; label: string; none: string }[] = [
  { id: 'all', label: 'Alles', none: 'Noch ist nichts geschehen, das in die Chronik gehört. Baue ein erstes Gebäude!' },
  { id: 'good', label: 'Erfolge', none: 'Noch keine Erfolge verzeichnet.' },
  { id: 'bad', label: 'Rückschläge', none: 'Keine Rückschläge. Möge es so bleiben.' },
  { id: 'neutral', label: 'Sonstiges', none: 'Nichts Weiteres zu berichten.' },
];

export function LogSheet({ onClose }: SheetProps<'log'>) {
  const state = useGame();
  const [tab, setTab] = useState<Tab>('log');
  return (
    <Sheet title={`Chronik von ${state.kingdomName}`} sub={`Regiert von ${state.rulerName}`} onClose={onClose}>
      <div className={styles.tabs}>
        <Tabs<Tab> value={tab} onChange={setTab} items={[{ id: 'log', label: 'Geschehnisse', icon: 'ui:scroll' }, { id: 'stats', label: 'Statistik', icon: 'ui:sort' }]} />
      </div>
      {tab === 'log' ? <Chronicle state={state} /> : <Stats state={state} />}
    </Sheet>
  );
}

const since = (seconds: number): string => {
  if (seconds < 60) return 'eben';
  if (seconds < 3600) return `vor ${Math.floor(seconds / 60)} Min.`;
  const h = Math.floor(seconds / 3600);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'vor 1 Tag' : `vor ${d} Tagen`;
};

function Chronicle({ state }: { state: GameState }) {
  const [filter, setFilter] = useState<Filter>('all');
  const entries = filter === 'all' ? state.log : state.log.filter((e) => e.tone === filter);
  return (
    <>
      <div className={styles.filters} role="group" aria-label="Chronik filtern">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={styles.filter} aria-pressed={filter === f.id} data-testid={`filter-${f.id}`} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      {entries.length === 0
        ? <Empty icon="ui:scroll">{FILTERS.find((f) => f.id === filter)!.none}</Empty>
        : <ol className={styles.list}>{entries.map((e) => <Entry key={e.id} entry={e} when={since(state.time - e.at)} />)}</ol>}
    </>
  );
}

function Entry({ entry, when }: { entry: LogEntry; when: string }) {
  return (
    <li className={styles.entry} data-tone={entry.tone}>
      <span className={styles.mark}><Icon name={hasIcon(entry.icon) ? entry.icon : 'ui:scroll'} size={32} /></span>
      <span className={styles.what}>{entry.text}<small>{when}</small></span>
    </li>
  );
}

const FEW = 6;

function Stats({ state }: { state: GameState }) {
  const [scope, setScope] = useState<Scope>('dynasty');
  const [all, setAll] = useState(false);
  const dynasties = state.prestige.count + 1;
  const groups = statGroups(state, scope);
  // Die meistbewegten Waren zuerst.
  const goods = goodsStats(state, scope).sort((a, b) => b.made + b.gathered - a.made - a.gathered);
  return (
    <>
      {dynasties > 1 && (
        <div className={styles.filters} role="group" aria-label="Zeitraum">
          <button type="button" className={styles.filter} aria-pressed={scope === 'dynasty'} onClick={() => setScope('dynasty')}>Diese Dynastie</button>
          <button type="button" className={styles.filter} aria-pressed={scope === 'all'} data-testid="scope-all" onClick={() => setScope('all')}>Alle Dynastien</button>
        </div>
      )}
      <dl className={styles.facts}>
        <div><Icon name="ui:time" size={32} /><dt>Regierungszeit</dt><dd>{playtime(playedSeconds(state, scope))}</dd></div>
        <div><Icon name="ui:calendar" size={32} /><dt>Gegründet</dt><dd>{dateText(state.createdAt)}</dd></div>
        <div><Icon name="ui:crown" size={32} /><dt>Level {state.level}</dt><dd>{ageName(state.age)}</dd></div>
        <div><Icon name="ui:legacy" size={32} /><dt>Dynastie</dt><dd>{dynasties}.</dd></div>
      </dl>
      {goods.length > 0 && (
        <Section title="Waren" icon="ui:storage" aside="hergestellt">
          <div className={styles.goods}>
            {(all ? goods : goods.slice(0, FEW)).map((g) => (
              <div key={g.res} className={styles.good}>
                <Icon name={`res:${g.res}`} size={32} />
                <span>{RESOURCE_MAP[g.res].name}<small>{[g.gathered > 0 && `${short(g.gathered)} gesammelt`, g.used > 0 && `${short(g.used)} verarbeitet`].filter(Boolean).join(' · ')}</small></span>
                <b>{short(g.made)}</b>
              </div>
            ))}
          </div>
          {goods.length > FEW && <Button small block onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : `Alle ${goods.length} Waren zeigen`}</Button>}
        </Section>
      )}
      {groups.map((g) => (
        <Section key={g.id} title={g.title} icon={g.icon}>
          <dl className={styles.table}>{g.rows.map((r) => <div key={r.key}><dt>{r.label}</dt><dd>{long(r.value)}</dd></div>)}</dl>
        </Section>
      ))}
      {groups.length === 0 && goods.length === 0 && <Empty icon="ui:sort">Sobald du anpackst, wird hier mitgezählt.</Empty>}
    </>
  );
}
