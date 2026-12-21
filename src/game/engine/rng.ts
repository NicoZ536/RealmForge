/** Deterministischer Zufall (mulberry32). Der Zustand liegt im Spielstand. */
export function randomFrom(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randomInt = (holder: { rng: number }, min: number, max: number): number =>
  min + Math.floor(randomFrom(holder) * (max - min + 1));

export function pick<T>(holder: { rng: number }, list: readonly T[]): T {
  if (list.length === 0) throw new Error('pick() auf leerer Liste');
  return list[Math.floor(randomFrom(holder) * list.length)] as T;
}

export function pickWeighted<T>(holder: { rng: number }, list: readonly T[], weight: (item: T) => number): T | null {
  const total = list.reduce((sum, item) => sum + Math.max(0, weight(item)), 0);
  if (total <= 0) return null;
  let roll = randomFrom(holder) * total;
  for (const item of list) {
    roll -= Math.max(0, weight(item));
    if (roll < 0) return item;
  }
  return list[list.length - 1] ?? null;
}

/** Stabiler Hash für Texte (z. B. Tages-Schlüssel → Startwert). */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
