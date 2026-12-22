/** Texte und kleine Zuordnungen für Menü, Spielstände und Einstellungen. */
import { AGES } from '../../game/data/ages';
import type { BackupReason, SlotMeta } from '../../store';
import { duration } from '../../utils/format';
import { AGE_ICON } from '../research/icons';

const two = (n: number) => String(n).padStart(2, '0');
const DAY = 86_400_000;

/** Wie lange ein Zeitpunkt her ist: „vor 5 Min.“, „gestern, 18:20“, „12.05.2026“. */
export function ago(ms: number, now = Date.now()): string {
  const s = (now - ms) / 1000;
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  const date = new Date(ms), today = new Date(now);
  const clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (ms >= midnight) return `heute, ${clock}`;
  if (ms >= midnight - DAY) return `gestern, ${clock}`;
  return dateText(ms);
}

export function dateText(ms: number): string {
  const date = new Date(ms);
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Spielzeit auf Minuten genau; Sekunden interessieren hier niemanden. */
export const playtime = (seconds: number): string => (seconds < 60 ? 'unter 1 Min.' : seconds < 3600 ? `${Math.floor(seconds / 60)} Min.` : duration(seconds));

export const ageIcon = (age: number): string => AGE_ICON[age] ?? AGE_ICON[0]!;
export const ageName = (age: number): string => AGES[age]?.name ?? AGES[0]!.name;

export const slotLine = (m: Pick<SlotMeta, 'age' | 'level'>): string => `${ageName(m.age)} · Level ${m.level}`;

export const BACKUP_NAMES: Record<BackupReason, string> = {
  auto: 'Automatisch', import: 'Vor dem Einspielen', prestige: 'Vor der neuen Dynastie', overwrite: 'Vor dem Überschreiben',
  migration: 'Vor der Umwandlung', restore: 'Vor dem Zurücksetzen',
};

/** Zuletzt gespielter Stand. */
export const latestSlot = (slots: readonly SlotMeta[]): SlotMeta | null =>
  slots.reduce<SlotMeta | null>((best, s) => (!best || s.savedAt > best.savedAt ? s : best), null);

export const KINGDOM_NAMES = [
  'Eichental', 'Falkenstein', 'Lindenau', 'Silberbach', 'Rabenfels', 'Sonnenhain', 'Wolfsgrund', 'Morgenwacht', 'Birkenfurt', 'Drachenfels',
  'Kornfeld', 'Nebelbrück', 'Hohenwald', 'Rosenau', 'Eisenberg', 'Winterfurt', 'Ahornheim', 'Seefeld', 'Weidenbruck', 'Steinhagen',
] as const;
export const RULER_NAMES = [
  'Alrik', 'Mathilda', 'Konrad', 'Isolde', 'Gerold', 'Adelheid', 'Leofric', 'Hildegard', 'Ansgar', 'Brunhild',
  'Roland', 'Gisela', 'Dietrich', 'Kunigunde', 'Tancred', 'Elinor', 'Wigmar', 'Rosalind', 'Eberhard', 'Theodora',
] as const;

/** Zufälliger Vorschlag, der sich vom bisherigen Namen unterscheidet. */
export function suggest(names: readonly string[], current: string, random: () => number = Math.random): string {
  const pool = names.filter((n) => n !== current);
  return pool[Math.floor(random() * pool.length)] ?? current;
}
