/**
 * Komponiert ganze Stücke in Kirchentonarten: Vorspiel, A A′ B A, Schluss. Alles entsteht aus
 * Tonleiterstufen, deshalb liegt jeder Ton in der Skala. Je Besetzung gibt es ein ausgeschriebenes
 * Leitthema (Nummer 0) und erzeugte Melodien nach denselben Regeln (Nummer 1 und höher).
 */
import type { VoiceId } from './instruments';

/** 0 = Zeitalter 0–1, 1 = 2–3, 2 = 4–5, 3 = 6. */
export type Style = 'menu' | 0 | 1 | 2 | 3;
export const styleOfAge = (age: number): Exclude<Style, 'menu'> => (age <= 1 ? 0 : age <= 3 ? 1 : age <= 5 ? 2 : 3);

type ModeId = 'dorian' | 'mixolydian' | 'aeolian';
export const MODES: Record<ModeId, readonly number[]> = {
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
};

/** Zeiten und Längen in Vierteln. */
export interface PieceNote { t: number; d: number; midi: number; v: number; voice: VoiceId }
export interface Piece {
  notes: PieceNote[];
  bpm: number;
  /** Gesamtlänge in Vierteln, ohne Ausklang. */
  beats: number;
  tonic: number;
  mode: ModeId;
  /** Abschnitte in Reihenfolge, z. B. „A“, „A′“, „B“, „A“. */
  form: { name: string; from: number; to: number }[];
}

interface Step { degree: number | null; d: number }
type Bar = Step[];
interface Section { bars: Bar[]; chords: readonly number[] }
interface Theme { a: Section; b: Section }

/** Liest „0:1.5 1:.5 2 r | …“: Stufe:Länge, Standardlänge 1, r = Pause, | = Taktstrich. */
function read(text: string, chords: readonly number[]): Section {
  const bars = text.split('|').map((bar) => bar.trim().split(/\s+/).map((token): Step => {
    const [degree = 'r', d = '1'] = token.split(':');
    return { degree: degree === 'r' ? null : Number(degree), d: Number(d) };
  }));
  return { bars, chords };
}

interface StyleDef {
  mode: ModeId;
  /** MIDI-Ton der Stufe 0 der Melodie. */
  tonic: number;
  bpm: number;
  /** Viertel je Takt; 3 = Sechsachteltakt. */
  bar: 3 | 4;
  /** Wie oft die Form A A′ B A durchlaufen wird. */
  rounds: number;
  /** Ausgleich, damit Solo und Ensemble ähnlich laut wirken. */
  level: number;
  theme: Theme;
}

const STYLES: Record<Style, StyleDef> = {
  menu: {
    mode: 'dorian', tonic: 62, bpm: 72, bar: 4, rounds: 1, level: 1.15,
    theme: {
      a: read('0:1.5 1:.5 2 4 | 3:1.5 2:.5 1 -1 | 0:1.5 1:.5 2 3 | 4:3 r | 4 6 5 4 | 3:1.5 4:.5 3 1 | 2 1 0 -1 | 0:4', [0, 6, 0, 4, 4, 6, 2, 0]),
      b: read('7:2 6 4 | 5:1.5 4:.5 3:2 | 4 6 7 8 | 9:1.5 8:.5 7:2 | 6:2 4 2 | 3:1.5 4:.5 5 3 | 4 3 2 1 | 1:3 r', [0, 3, 4, 0, 2, 3, 4, 4]),
    },
  },
  0: {
    mode: 'aeolian', tonic: 62, bpm: 76, bar: 4, rounds: 1, level: 1.8,
    theme: {
      a: read('0 2 4:1.5 3:.5 | 2:1.5 1:.5 0:2 | 1 2 3 1 | 4:3 r | 5 4 3:1.5 2:.5 | 3 2 1:2 | 2 1 0 -1 | 0:4', [0, 0, 6, 4, 5, 6, 2, 0]),
      b: read('7:2 6 5 | 4:3 2 | 5 4 5 6 | 4:3 r | 3:1.5 4:.5 5 3 | 2:1.5 3:.5 4 2 | 1 2 1 -1 | 1:3 r', [5, 2, 5, 0, 3, 2, 6, 4]),
    },
  },
  1: {
    mode: 'mixolydian', tonic: 67, bpm: 104, bar: 3, rounds: 2, level: 1,
    theme: {
      a: read('0 1:.5 2 4:.5 | 3 2:.5 1:1.5 | 0 1:.5 2:.5 3:.5 4:.5 | 4:2.5 r:.5 | 6 5:.5 4 2:.5 | 3:.5 4:.5 3:.5 1:1.5 | 2 1:.5 0:.5 -1:.5 1:.5 | 0:2.5 r:.5', [0, 1, 0, 4, 6, 1, 4, 0]),
      b: read('4 4:.5 5 6:.5 | 7:1.5 6:1.5 | 5 5:.5 6 5:.5 | 4:2.5 r:.5 | 4 5:.5 6 4:.5 | 5 3:.5 1:1.5 | 2:.5 3:.5 4:.5 3:.5 2:.5 1:.5 | 1:2.5 r:.5', [4, 0, 3, 0, 4, 1, 0, 4]),
    },
  },
  2: {
    mode: 'dorian', tonic: 69, bpm: 84, bar: 4, rounds: 1, level: 0.85,
    theme: {
      a: read('0:2 4 4 | 3:1.5 2:.5 3 1 | 2:2 3 4 | 1:3 r | 4:2 5 6 | 4:1.5 3:.5 2 3 | 1:1.5 2:.5 1 -1 | 0:4', [0, 3, 2, 4, 4, 2, 6, 0]),
      b: read('7:2 6 4 | 5:1.5 4:.5 3:2 | 6:2 4 2 | 3:1.5 2:.5 1:2 | 2 3 4 6 | 5:1.5 6:.5 5 3 | 4 2 1 2 | 1:3 r', [0, 3, 2, 6, 2, 3, 2, 4]),
    },
  },
  3: {
    mode: 'mixolydian', tonic: 69, bpm: 160, bar: 3, rounds: 2, level: 0.8,
    theme: {
      a: read('0:.5 0:.5 0:.5 1 2:.5 | 4 4:.5 3 2:.5 | 3:.5 2:.5 1:.5 2 0:.5 | 1:1.5 4:1.5 | 0:.5 0:.5 0:.5 1 2:.5 | 4 5:.5 6 4:.5 | 5:.5 4:.5 3:.5 2:.5 1:.5 -1:.5 | 0:2.5 r:.5', [0, 0, 3, 4, 0, 4, 6, 0]),
      b: read('7 7:.5 6 5:.5 | 4 5:.5 4:1.5 | 6 6:.5 5 4:.5 | 3 4:.5 3:1.5 | 5 5:.5 4 3:.5 | 4 3:.5 2 0:.5 | 1:.5 2:.5 3:.5 2:.5 1:.5 2:.5 | 1:2.5 r:.5', [3, 0, 4, 6, 3, 0, 6, 4]),
    },
  },
};

// ───────────────────────────── Zufall und Stufen ─────────────────────────────

function dice(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const choose = <T>(roll: () => number, list: readonly T[]): T => list[Math.floor(roll() * list.length)] as T;

const toMidi = (tonic: number, mode: ModeId, degree: number): number => {
  const octave = Math.floor(degree / 7);
  return tonic + octave * 12 + (MODES[mode][degree - octave * 7] ?? 0);
};

// ───────────────────────────── Erzeugte Melodien ─────────────────────────────

/** Harmoniefolgen ohne verminderte Dreiklänge; die erste Hälfte öffnet, die zweite schließt auf der I. Stufe. */
const HARMONY: Record<ModeId, { open: number[][]; close: number[][]; middle: number[][] }> = {
  dorian: { open: [[0, 3, 0, 4], [0, 6, 0, 4], [0, 2, 3, 6]], close: [[0, 3, 6, 0], [2, 6, 4, 0], [0, 2, 6, 0]], middle: [[2, 6, 3, 0], [3, 0, 2, 6], [6, 2, 3, 4]] },
  mixolydian: { open: [[0, 6, 0, 4], [0, 3, 0, 6], [0, 1, 3, 4]], close: [[0, 3, 6, 0], [3, 0, 4, 0], [0, 6, 3, 0]], middle: [[3, 0, 6, 3], [6, 3, 0, 4], [4, 0, 3, 6]] },
  aeolian: { open: [[0, 5, 6, 4], [0, 3, 0, 6], [0, 2, 5, 4]], close: [[5, 6, 4, 0], [0, 3, 6, 0], [2, 6, 4, 0]], middle: [[5, 2, 6, 0], [2, 6, 3, 4], [3, 0, 5, 6]] },
};
const RHYTHMS: Record<3 | 4, number[][]> = {
  4: [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [2, 1, 1], [1, 1, 1.5, 0.5], [1.5, 0.5, 2], [1, 0.5, 0.5, 1, 1]],
  3: [[1, 0.5, 1, 0.5], [1, 0.5, 1.5], [0.5, 0.5, 0.5, 1, 0.5], [1, 0.5, 0.5, 0.5, 0.5], [1.5, 1, 0.5]],
};

/** Nächstgelegener Akkordton zu einer Zielhöhe. */
function chordTone(chord: number, target: number): number {
  let best = chord;
  for (let octave = -2; octave <= 2; octave++) {
    for (const step of [0, 2, 4]) {
      const degree = chord + step + octave * 7;
      if (Math.abs(degree - target) < Math.abs(best - target)) best = degree;
    }
  }
  return best;
}

/** Vier Takte: schwere Zeiten auf Akkordtönen entlang eines Bogens, dazwischen Schritte; Schluss auf `last`. */
function phrase(roll: () => number, meter: 3 | 4, chords: readonly number[], cells: readonly number[][], base: number, height: number, last: number): Bar[] {
  const heavy = meter === 4 ? 2 : 1.5;
  const onsets: { bar: number; at: number; d: number }[] = [];
  for (let bar = 0; bar < 3; bar++) {
    let at = 0;
    for (const d of cells[bar] ?? []) {
      onsets.push({ bar, at, d });
      at += d;
    }
  }
  onsets.push({ bar: 3, at: 0, d: meter - (meter === 4 ? 1 : 0.5) });
  let previous = base;
  const strong = onsets.map(({ bar, at }, i) => {
    if (i === onsets.length - 1) return last;
    if (at % heavy !== 0) return null;
    const x = (bar + at / meter) / 3;
    const goal = base + height * Math.sin(Math.PI * Math.min(1, x * 0.9 + 0.08)) + (roll() - 0.5) * 1.6;
    // Höchstens eine Quinte springen.
    previous = chordTone(chords[bar] ?? 0, Math.min(previous + 4, Math.max(previous - 4, goal)));
    return previous;
  });
  const degrees = strong.map((value, i) => {
    if (value !== null) return value;
    let from = i, to = i;
    while (strong[from] === null) from--;
    while (strong[to] === null) to++;
    const a = strong[from] ?? 0, b = strong[to] ?? 0;
    // Zwischen gleichen Tönen eine Wechselnote, sonst schrittweise weiter.
    if (a === b) return a + ((i - from) % 2 === 1 ? (roll() < 0.6 ? 1 : -1) : 0);
    return Math.round(a + ((b - a) * (i - from)) / (to - from));
  });
  const bars: Bar[] = [[], [], [], []];
  onsets.forEach(({ bar, d }, i) => bars[bar]?.push({ degree: degrees[i] ?? 0, d }));
  bars[3]?.push({ degree: null, d: meter === 4 ? 1 : 0.5 });
  return bars;
}

function invent(roll: () => number, mode: ModeId, meter: 3 | 4): Theme {
  const harmony = HARMONY[mode];
  const motif = choose(roll, RHYTHMS[meter]);
  const answer = choose(roll, RHYTHMS[meter].filter((r) => r !== motif));
  const cells = [motif, answer, motif];
  const open = choose(roll, harmony.open), close = choose(roll, harmony.close), middle = choose(roll, harmony.middle);
  const lift = 3 + Math.floor(roll() * 3);
  const first = phrase(roll, meter, open, cells, 0, lift, chordTone(open[3] ?? 4, 4));
  const second = phrase(roll, meter, close, cells, 3, 2, 0);
  const contrast = [choose(roll, RHYTHMS[meter]), motif, choose(roll, RHYTHMS[meter])];
  const back = choose(roll, harmony.open);
  const third = phrase(roll, meter, middle, contrast, 5, 3, chordTone(middle[3] ?? 0, 5));
  const fourth = phrase(roll, meter, back, contrast, 5, -2, chordTone(back[3] ?? 4, 2));
  return { a: { bars: [...first, ...second], chords: [...open, ...close] }, b: { bars: [...third, ...fourth], chords: [...middle, ...back] } };
}

/** Verziert Wiederholungen: lange Töne erhalten Durchgangs- oder Wechselnoten. */
function ornament(roll: () => number, section: Section): Section {
  const flat = section.bars.flat();
  let index = 0;
  const bars = section.bars.map((bar, b) => bar.flatMap((step): Bar => {
    const next = flat[++index];
    if (step.degree === null || step.d < 1 || step.d > 2 || b % 4 === 3 || !next || next.degree === null || roll() > 0.45) return [step];
    const gap = next.degree - step.degree;
    const between = Math.abs(gap) >= 2 ? step.degree + Math.sign(gap) * Math.floor(Math.abs(gap) / 2) : step.degree + (gap === 0 ? 1 : -Math.sign(gap));
    return [{ degree: step.degree, d: step.d - 0.5 }, { degree: between, d: 0.5 }];
  }));
  return { ...section, bars };
}

// ───────────────────────────── Satz ─────────────────────────────

/** Welche Stimmen in welchem Durchgang mitspielen. */
interface Setting { melody: VoiceId[]; second?: VoiceId; harp?: boolean; lute?: boolean; viol?: boolean; drone?: boolean; drum?: 0 | 1 | 2; bell?: boolean }

const SETTINGS: Record<Style, readonly Setting[]> = {
  menu: [
    { melody: ['harp'], harp: true, drone: true },
    { melody: ['flute'], harp: true, viol: true, drone: true },
    { melody: ['flute'], second: 'flute2', harp: true, viol: true },
    { melody: ['flute', 'harp'], harp: true, viol: true, drone: true, bell: true },
  ],
  0: [{ melody: ['lute'], lute: true }, { melody: ['lute'], lute: true, drone: true }, { melody: ['lute'], lute: true }, { melody: ['lute'], lute: true, drone: true }],
  1: [
    { melody: ['lute'], lute: true, drone: true }, { melody: ['flute'], lute: true, drone: true, drum: 1 },
    { melody: ['flute'], lute: true, drum: 1 }, { melody: ['flute', 'lute'], lute: true, drone: true, drum: 1 },
  ],
  2: [
    { melody: ['flute'], harp: true, viol: true, drum: 1 }, { melody: ['flute'], second: 'flute2', harp: true, viol: true, drum: 1 },
    { melody: ['harp'], lute: true, viol: true, drone: true }, { melody: ['flute', 'lute'], second: 'flute2', harp: true, viol: true, drum: 1, bell: true },
  ],
  3: [
    { melody: ['flute'], lute: true, drum: 1, drone: true }, { melody: ['flute'], second: 'flute2', lute: true, drum: 2, drone: true },
    { melody: ['lute', 'flute2'], harp: true, viol: true, drum: 1 }, { melody: ['flute', 'lute'], second: 'flute2', lute: true, viol: true, drum: 2, bell: true, drone: true },
  ],
};

/** Nachts und im Schlussteil ruhiger: ohne Trommel, Schellen und zweite Flöte. */
const hush = ({ melody, harp, lute, viol, drone }: Setting): Setting => ({
  melody: melody.slice(0, 1), harp: !!harp, lute: !!lute, viol: !!viol, drone: !!drone,
});

export function compose(style: Style, number: number, calm = false): Piece {
  const def = STYLES[style];
  const { mode, tonic, bar: meter, level } = def;
  const roll = dice(number * 7919 + (style === 'menu' ? 5 : style) * 104729 + 17);
  const theme = number === 0 ? def.theme : invent(roll, mode, meter);
  const notes: PieceNote[] = [];
  const form: Piece['form'] = [];
  const add = (voice: VoiceId, t: number, d: number, degree: number, v: number, shift = 0) =>
    notes.push({ voice, t, d, midi: toMidi(tonic, mode, degree) + shift, v: v * level });
  const hit = (voice: 'dum' | 'tek' | 'jingle', t: number, v: number) => notes.push({ voice, t, d: 0.25, midi: 60, v: v * level });
  // Begleitinstrumente liegen ein bis zwei Oktaven unter der Melodie.
  const low = tonic >= 66 ? -24 : -12;

  const accompany = (t: number, chord: number, s: Setting, strength: number, last: boolean) => {
    // Akkordgrundton in enger Lage um die Tonika halten.
    const root = chord > 3 ? chord - 7 : chord;
    if (s.lute) {
      if (last) {
        [0, 4, 7, 9].forEach((step, i) => add('lute', t + i * 0.06, meter, root + step, 0.5 * strength, low));
      } else if (style === 3) {
        for (const at of [0, 1.5]) [0, 4, 7, 9].forEach((step, i) => add('lute', t + at + i * 0.035, 1.2, root + step, (at ? 0.36 : 0.5) * strength, low));
        add('lute', t + 1, 0.5, root + 7, 0.28 * strength, low);
        add('lute', t + 2.5, 0.5, root + 4, 0.28 * strength, low);
      } else {
        const pattern = meter === 3 ? [0, 4, 7, 9, 7, 4] : [0, 4, 7, 9, 4, 7, 9, 7];
        pattern.forEach((step, i) => {
          // Im Solo atmet die Begleitung: Bass und wenige Füllnoten.
          if (style === 0 && (i === 1 || i === 5 || i === 7) && s.melody[0] === 'lute') return;
          add('lute', t + i * 0.5, i === 0 ? 2 : 0.7, root + step, (i === 0 ? 0.55 : 0.27) * strength, low);
        });
      }
    }
    if (s.harp) {
      const steps = last ? [0, 4, 7, 9, 11, 14] : meter === 3 ? [0, 4, 9, 7, 9, 4] : [0, 4, 7, 9, 11, 9, 7, 4];
      steps.forEach((step, i) => add('harp', t + i * (last ? 0.18 : 0.5), last ? meter : 1, root + step, (i === 0 ? 0.5 : 0.3) * strength, low));
    }
    if (s.viol) for (const step of [0, 4, 9]) add('viol', t, meter, root + step, 0.8 * strength, tonic >= 66 ? -12 : 0);
    if (s.drum && !last) {
      if (meter === 4) {
        hit('dum', t, 0.7);
        hit('tek', t + 2, 0.45);
        hit('tek', t + 3, 0.28);
        if (roll() < 0.3) hit('tek', t + 3.5, 0.24);
      } else {
        hit('dum', t, 0.8);
        hit('tek', t + 1.5, 0.45);
        if (s.drum === 2) {
          hit('dum', t + 1.5, 0.4);
          for (const at of [0.5, 1, 2, 2.5]) hit('jingle', t + at, at % 1 ? 0.35 : 0.5);
        } else if (roll() < 0.55) hit('tek', t + 2.5, 0.25);
      }
    } else if (s.drum) hit('dum', t, 0.8);
  };

  const sing = (t: number, section: Section, s: Setting, strength: number) => {
    let at = t;
    section.bars.forEach((bar, b) => {
      const final = b === section.bars.length - 1;
      let inside = 0;
      for (const { degree, d } of bar) {
        if (degree !== null) {
          const accent = inside === 0 ? 1 : inside % (meter / 2) === 0 ? 0.9 : 0.78;
          s.melody.forEach((voice, i) => {
            // Zweite Melodiestimme verdoppelt leiser; die Laute spielt neben der Flöte eine Oktave tiefer.
            const under = voice === 'lute' && tonic >= 66 ? -12 : 0;
            add(voice, at, d, degree, strength * accent * (i === 0 ? 0.95 : 0.5) * (voice === 'lute' || voice === 'harp' ? 0.9 : 0.8), under);
          });
          // Untere Terz; am Schluss Einklang.
          if (s.second && d >= 0.5) add(s.second, at, d, final ? degree : degree - 2, strength * accent * 0.7);
          if (s.bell && inside === 0 && b % 2 === 0) add('bell', at, 1, degree, 0.6 * strength, 12);
        }
        at += d;
        inside += d;
      }
    });
  };

  let t = 0;
  // Vorspiel: zwei Takte Begleitung auf der Tonika.
  const opening = SETTINGS[style][0] as Setting;
  const intro = calm ? hush(opening) : opening;
  for (let i = 0; i < 2; i++) accompany(t + i * meter, i === 1 ? 6 : 0, { ...intro, drum: 0 }, 0.75, false);
  form.push({ name: 'Vorspiel', from: 0, to: 2 * meter });
  t += 2 * meter;

  for (let round = 0; round < def.rounds; round++) {
    const varied = ornament(roll, theme.a);
    const plan: { name: string; section: Section; setting: number; strength: number }[] = [
      { name: 'A', section: theme.a, setting: round === 0 ? 0 : 1, strength: 0.82 },
      { name: 'A′', section: varied, setting: 1, strength: 0.9 },
      { name: 'B', section: round === 0 ? theme.b : ornament(roll, theme.b), setting: 2, strength: 0.88 },
      { name: 'A', section: round === def.rounds - 1 ? theme.a : varied, setting: 3, strength: 1 },
    ];
    for (const part of plan) {
      const written = SETTINGS[style][part.setting] as Setting;
      const s = calm ? hush(written) : written;
      const strength = part.strength * (calm ? 0.8 : 1);
      sing(t, part.section, s, strength);
      const { chords } = part.section;
      chords.forEach((chord, i) => accompany(t + i * meter, chord, s, strength, i === chords.length - 1 && part.name === 'A' && part.setting === 3 && round === def.rounds - 1));
      const length = chords.length * meter;
      if (s.drone) for (const step of [0, 4]) add('drone', t, length, step, (step ? 0.6 : 1) * strength, low);
      form.push({ name: part.name, from: t, to: t + length });
      t += length;
    }
  }
  notes.sort((a, b) => a.t - b.t);
  return { notes, bpm: def.bpm * (calm ? 0.88 : 1), beats: t, tonic, mode, form };
}
