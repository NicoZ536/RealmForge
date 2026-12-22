import { SLOTS, useSession, type SlotId } from '../../store';
import { Icon } from '../kit';
import { ageIcon, slotLine } from './text';
import styles from './menu.module.css';

/** Auswahl eines Speicherplatzes; belegte Plätze zeigen, was dort überschrieben würde. */
export function SlotPicker({ value, onChange }: { value: SlotId | null; onChange: (slot: SlotId) => void }) {
  const slots = useSession((s) => s.slots);
  return (
    <div className={styles.picker} role="radiogroup" aria-label="Speicherplatz">
      {SLOTS.map((slot) => {
        const meta = slots.find((s) => s.slot === slot);
        return (
          <button key={slot} type="button" role="radio" aria-checked={value === slot} className={styles.pick} data-testid={`pick-${slot}`} onClick={() => onChange(slot)}>
            <span className={styles.number}>{slot}</span>
            {meta ? <Icon name={ageIcon(meta.age)} size={36} /> : null}
            <span className={styles.text}>
              {meta ? <><b>{meta.kingdomName}</b><small>{slotLine(meta)}</small></> : <span className={styles.free}>Freier Platz</span>}
            </span>
            {value === slot && <Icon name="ui:check" size={24} />}
          </button>
        );
      })}
    </div>
  );
}
