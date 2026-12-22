/** Kosmetischer Tageslauf (~8 Minuten): überwiegend Tag, warme Dämmerung, kurze Nacht. */
export const DAY_LENGTH = 480;

export interface Light {
  /** Multiplikationsfarbe der Szene; null = volles Tageslicht. */
  tint: string | null;
  /** 0 = Tag … 1 = tiefe Nacht. Steuert Fenster, Laternen und Glühwürmchen. */
  night: number;
}

/** Stützstellen: Tageszeit 0..1, Farbe, Nachtanteil. */
const KEYS: readonly (readonly [number, number, number, number, number])[] = [
  [0, 255, 226, 214, 0.12],
  [0.05, 255, 248, 236, 0],
  [0.12, 255, 255, 255, 0],
  [0.6, 255, 255, 255, 0],
  [0.68, 255, 232, 196, 0.05],
  [0.74, 250, 186, 150, 0.45],
  [0.79, 158, 134, 190, 0.85],
  [0.83, 98, 108, 178, 1],
  [0.93, 92, 104, 176, 1],
  [0.97, 170, 150, 196, 0.6],
  [1, 255, 226, 214, 0.12],
];

const DAYLIGHT: Light = { tint: null, night: 0 };

export function lightAt(time: number): Light {
  const t = ((time % 1) + 1) % 1;
  if (t >= 0.12 && t <= 0.6) return DAYLIGHT;
  let i = 1;
  while (i < KEYS.length - 1 && KEYS[i]![0] < t) i++;
  const a = KEYS[i - 1]!, b = KEYS[i]!;
  const k = (t - a[0]) / (b[0] - a[0]);
  const c = (n: 1 | 2 | 3) => Math.round(a[n] + (b[n] - a[n]) * k);
  return { tint: `rgb(${c(1)},${c(2)},${c(3)})`, night: a[4] + (b[4] - a[4]) * k };
}
