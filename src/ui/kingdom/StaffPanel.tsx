import { BUILDING_MAP } from '../../game/data/buildings';
import { PROFESSION_MAP } from '../../game/data/professions';
import { workerSlots } from '../../game/engine/staffing';
import { setPriority } from '../../game/systems/buildings';
import { freeCitizens, setWorkers } from '../../game/systems/population';
import type { Building, Priority } from '../../game/types';
import { act, useGame } from '../../store';
import { short } from '../../utils/format';
import { Button, Icon, Section, Stepper } from '../kit';
import css from './building.module.css';

const RANKS: [Priority, string][] = [[0, 'Niedrig'], [1, 'Normal'], [2, 'Hoch']];
const FACES = 10;

/** Besetzung eines Gebäudes samt Priorität bei der Verteilung. */
export function StaffPanel({ b }: { b: Building }) {
  const state = useGame();
  const def = BUILDING_MAP[b.type];
  if (!def.workers) return null;
  const job = PROFESSION_MAP[def.workers.profession];
  const slots = workerSlots(def, b.level);
  const free = freeCitizens(state);
  const max = Math.min(slots, b.workers + free);
  const set = (n: number) => act((s) => setWorkers(s, b.uid, n));
  return (
    <Section title="Arbeiter" icon="ui:population" aside={free > 0 ? `${short(free)} Bewohner frei` : 'niemand frei'}>
      <div className={css.staff}>
        {slots <= FACES ? (
          <span className={css.faces} aria-hidden>
            {Array.from({ length: slots }, (_, i) => <i key={i} data-on={i < b.workers}><Icon name={`prof:${job.id}`} size={24} /></i>)}
          </span>
        ) : <span className={css.crowd}><Icon name={`prof:${job.id}`} size={32} />{job.plural}</span>}
        <Stepper label={job.plural} value={b.workers} max={max} onChange={set} step={slots > 40 ? 5 : 1} format={(n) => `${n}/${slots}`} />
        {b.workers < max && <Button small variant="primary" onClick={() => set(max)} data-testid="fill">Alle</Button>}
      </div>
      <div className={css.rank} role="radiogroup" aria-label="Priorität bei der Verteilung">
        <span>Priorität</span>
        {RANKS.map(([rank, name]) => <button key={rank} type="button" role="radio" aria-checked={b.priority === rank} onClick={() => act((s) => setPriority(s, b.uid, rank))}>{name}</button>)}
      </div>
    </Section>
  );
}
