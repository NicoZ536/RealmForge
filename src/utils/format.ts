const UNITS: readonly [number, string][] = [[1e15, 'Brd.'], [1e12, 'Bio.'], [1e9, 'Mrd.'], [1e6, 'Mio.'], [1e3, 'Tsd.']];
const COMPACT: readonly [number, string][] = [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

const de = (value: number, digits: number) => value.toLocaleString('de-DE', { maximumFractionDigits: digits });

function digitsFor(scaled: number): number {
  return scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
}

let compactFrom = 10_000;
/** Einstellung „Zahlen ausschreiben“: Kürzel erst ab hunderttausend statt ab zehntausend; mehr Ziffern fassen die Leisten nicht. */
export const setNumberFormat = (format: 'short' | 'full'): void => { compactFrom = format === 'full' ? 100_000 : 10_000; };

/** Kompakte Zahl für enge Stellen: 1.234 · 12,3K · 4,56M. Rundet ab, damit nie mehr angezeigt wird als vorhanden. */
export const short = (value: number): string => abbreviate(value, compactFrom);

/** Wie `short`, zeigt kleine Mengen aber mit einer Nachkommastelle: 1,2 · 48,5 · 120. Für Werte, die in Bruchteilen wachsen. */
export const fine = (value: number): string => (value < 100 ? de(Math.floor(value * 10 + 1e-6) / 10, 1) : short(value));

/** Wie `short`, kürzt aber immer ab fünf Ziffern: für die Kopfleiste, deren sechs Zellen auch bei „Zahlen ausschreiben“ nicht breiter werden. */
export const tight = (value: number): string => abbreviate(value, 10_000);

function abbreviate(value: number, from: number): string {
  const sign = value < 0 ? '−' : '';
  const v = Math.abs(value);
  if (v < from) return sign + de(Math.floor(v + 1e-6), 0);
  for (const [size, unit] of COMPACT) {
    if (v >= size) {
      const scaled = v / size;
      const f = 10 ** digitsFor(scaled);
      return `${sign}${de(Math.floor(scaled * f + 1e-6) / f, 2)}${unit}`;
    }
  }
  return sign + de(v, 0);
}

/** Ausgeschriebene Zahl: 1.234.567 bzw. 12,3 Mio. */
export function long(value: number): string {
  const v = Math.abs(value);
  if (v < 1e6) return (value < 0 ? '−' : '') + de(Math.floor(v + 1e-6), 0);
  for (const [size, unit] of UNITS) {
    if (v >= size) return `${value < 0 ? '−' : ''}${de(v / size, digitsFor(v / size))} ${unit}`;
  }
  return de(value, 0);
}

/** Rate mit Vorzeichen, z. B. +12,5 oder −3. */
export function rate(value: number): string {
  const v = Math.abs(value);
  if (v < 0.05) return '±0';
  const text = v < 10 ? de(v, 1) : v < 10_000 ? de(v, 0) : short(v);
  return `${value > 0 ? '+' : '−'}${text}`;
}

export const percent = (value: number, digits = 0): string => `${de(value * 100, digits)} %`;
export const signedPercent = (value: number, digits = 0): string => `${value >= 0 ? '+' : '−'}${de(Math.abs(value) * 100, digits)} %`;

/** Dauer: 45 s · 3:20 min · 2 h 15 min · 1 T 4 h */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`;
  return `${Math.floor(h / 24)} T ${h % 24} h`;
}
