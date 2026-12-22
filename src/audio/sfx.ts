import type { Graph } from './graph';

/** Bausteine für kurze Klänge; Zeiten in Sekunden relativ zum Auslösen. */
class Kit {
  private readonly graph: Graph;
  private readonly start: number;
  /** Leichte Verstimmung, damit Wiederholungen lebendig bleiben. */
  private readonly drift: number;
  constructor(graph: Graph, start: number, drift: number) {
    this.graph = graph;
    this.start = start;
    this.drift = drift;
  }

  private envelope(at: number, peak: number, attack: number, dur: number): GainNode {
    const gain = this.graph.ctx.createGain();
    const t = this.start + at;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
    gain.connect(this.graph.sfx);
    return gain;
  }

  tone(o: { f: number; to?: number; at?: number; dur: number; g: number; type?: OscillatorType; attack?: number; lowpass?: number }): this {
    const { ctx } = this.graph;
    const at = o.at ?? 0;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    const t = this.start + at;
    osc.frequency.setValueAtTime(o.f * this.drift, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * this.drift, t + o.dur * 0.8);
    const out = this.envelope(at, o.g, o.attack ?? 0.003, o.dur);
    if (o.lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = o.lowpass;
      osc.connect(filter).connect(out);
    } else {
      osc.connect(out);
    }
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
    return this;
  }

  noise(o: { f: number; to?: number; q?: number; type?: BiquadFilterType; at?: number; dur: number; g: number; attack?: number }): this {
    const { ctx, noise } = this.graph;
    const at = o.at ?? 0;
    const t = this.start + at;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'bandpass';
    filter.Q.value = o.q ?? 1;
    filter.frequency.setValueAtTime(o.f * this.drift, t);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to * this.drift, t + o.dur);
    source.connect(filter).connect(this.envelope(at, o.g, o.attack ?? 0.002, o.dur));
    source.start(t, (at * 7.3 + this.drift) % 0.9);
    source.stop(t + o.dur + 0.05);
    return this;
  }

  /** Metallischer Glockenklang mit unharmonischen Teiltönen. */
  bell(f: number, at: number, dur: number, g: number): this {
    return this.tone({ f, at, dur, g }).tone({ f: f * 2.76, at, dur: dur * 0.55, g: g * 0.35 }).tone({ f: f * 5.4, at, dur: dur * 0.25, g: g * 0.15 });
  }

  /** Naturhorn: gefilterter Sägezahn mit weichem Ansatz. */
  horn(f: number, at: number, dur: number, g: number): this {
    return this.tone({ f, at, dur, g, type: 'sawtooth', attack: 0.04, lowpass: f * 3.2 }).tone({ f: f * 1.004, at, dur, g: g * 0.6, type: 'triangle', attack: 0.05 });
  }

  /** Harfenartiger Zupfton. */
  pluck(f: number, at: number, dur: number, g: number): this {
    return this.tone({ f, at, dur, g, type: 'triangle' }).tone({ f: f * 2, at, dur: dur * 0.5, g: g * 0.3 });
  }

  drum(at: number, g: number, f = 95): this {
    return this.tone({ f: f * 1.5, to: f * 0.6, at, dur: 0.32, g }).noise({ f: 300, type: 'lowpass', at, dur: 0.06, g: g * 0.5 });
  }

  /** Hammerschlag auf Holz. */
  knock(at: number, g: number, f = 420): this {
    return this.tone({ f, to: f * 0.62, at, dur: 0.07, g, type: 'triangle' }).noise({ f: 1900, q: 1.4, at, dur: 0.035, g: g * 0.8 });
  }
}

const chord = (k: Kit, notes: readonly number[], at: number, dur: number, g: number, play: 'horn' | 'pluck' | 'bell') => {
  for (const f of notes) k[play](f, at, dur, g);
};

// Töne in D: passend zur Musik, damit Fanfaren nicht reiben.
const D4 = 293.66, E4 = 329.63, G4 = 392, A4 = 440, B4 = 493.88, D5 = 587.33, E5 = 659.26, FIS5 = 739.99, G5 = 783.99, A5 = 880, B5 = 987.77, D6 = 1174.66, FIS6 = 1479.98, A6 = 1760;

const SOUNDS = {
  tap: (k: Kit) => k.tone({ f: 620, to: 430, dur: 0.05, g: 0.16, type: 'triangle' }).noise({ f: 2400, q: 1, dur: 0.018, g: 0.08 }),
  tab: (k: Kit) => k.noise({ f: 1500, to: 2900, q: 1.2, dur: 0.09, g: 0.12, attack: 0.02 }).tone({ f: 520, dur: 0.06, g: 0.09, type: 'triangle' }),
  // Pergament entrollen bzw. zusammenrollen.
  open: (k: Kit) => k.noise({ f: 900, to: 3200, q: 0.9, dur: 0.17, g: 0.28, attack: 0.04 }).tone({ f: 330, to: 440, dur: 0.12, g: 0.07, type: 'triangle' }),
  close: (k: Kit) => k.noise({ f: 2800, to: 800, q: 0.9, dur: 0.14, g: 0.22, attack: 0.02 }).tone({ f: 420, to: 300, dur: 0.1, g: 0.06, type: 'triangle' }),
  place: (k: Kit) => k.tone({ f: 170, to: 80, dur: 0.14, g: 0.4 }).noise({ f: 700, type: 'lowpass', dur: 0.09, g: 0.25 }).knock(0.05, 0.12, 330),

  // Sammeln
  gather_wood: (k: Kit) => k.tone({ f: 260, to: 120, dur: 0.1, g: 0.3, type: 'triangle' }).noise({ f: 1300, q: 0.8, dur: 0.06, g: 0.27 }).noise({ f: 3400, q: 2, at: 0.03, dur: 0.05, g: 0.07 }),
  gather_stone: (k: Kit) => k.tone({ f: 2350, dur: 0.09, g: 0.09 }).tone({ f: 3710, dur: 0.06, g: 0.05 }).noise({ f: 4200, q: 1.6, dur: 0.03, g: 0.22 }).tone({ f: 190, to: 110, dur: 0.07, g: 0.16, type: 'triangle' }),
  gather_food: (k: Kit) => k.noise({ f: 3800, q: 0.8, dur: 0.07, g: 0.3, attack: 0.012 }).noise({ f: 2700, q: 0.8, at: 0.06, dur: 0.09, g: 0.3, attack: 0.012 }).tone({ f: 480, to: 700, at: 0.05, dur: 0.05, g: 0.1 }),
  gather_gold: (k: Kit) => k.bell(2093, 0, 0.22, 0.12).bell(2637, 0.045, 0.24, 0.1),
  gather_clay: (k: Kit) => k.tone({ f: 330, to: 95, dur: 0.12, g: 0.34 }).noise({ f: 520, to: 1500, q: 3.5, dur: 0.12, g: 0.4, attack: 0.015 }),
  gather_fiber: (k: Kit) => k.noise({ f: 5200, to: 3000, q: 0.7, dur: 0.13, g: 0.17, attack: 0.03 }).noise({ f: 2100, q: 2, at: 0.08, dur: 0.04, g: 0.1 }),
  crit: (k: Kit) => k.bell(D6, 0, 0.4, 0.13).bell(FIS6, 0.05, 0.4, 0.12).bell(A6, 0.1, 0.55, 0.12),

  // Bauen
  build_start: (k: Kit) => k.knock(0, 0.36).knock(0.15, 0.3, 460).knock(0.3, 0.38, 400),
  build_done: (k: Kit) => k.knock(0, 0.26).pluck(D5, 0.09, 0.4, 0.17).pluck(A5, 0.18, 0.6, 0.17),
  upgrade: (k: Kit) => k.knock(0, 0.22, 500).pluck(D5, 0.08, 0.35, 0.15).pluck(FIS5, 0.16, 0.35, 0.15).pluck(A5, 0.24, 0.6, 0.17),

  // Fortschritt
  research: (k: Kit) => k.pluck(B4, 0, 0.5, 0.13).pluck(E5, 0.1, 0.5, 0.13).pluck(G5, 0.2, 0.5, 0.13).bell(B5, 0.32, 0.9, 0.11),
  discover: (k: Kit) => k.horn(D4, 0, 0.35, 0.13).horn(A4, 0.24, 0.8, 0.15),
  quest_ready: (k: Kit) => k.pluck(A5, 0, 0.35, 0.13).pluck(D6, 0.1, 0.55, 0.13),
  quest: (k: Kit) => {
    k.pluck(D5, 0, 0.3, 0.15).pluck(FIS5, 0.08, 0.3, 0.15).pluck(A5, 0.16, 0.3, 0.15);
    chord(k, [D5, A5, D6], 0.26, 0.9, 0.11, 'pluck');
    k.bell(D6, 0.26, 0.8, 0.07);
  },
  levelup: (k: Kit) => {
    k.horn(D4, 0, 0.18, 0.13).horn(G4, 0.15, 0.18, 0.13).horn(A4, 0.3, 0.24, 0.13);
    chord(k, [D4, A4, D5], 0.48, 0.95, 0.1, 'horn');
    k.drum(0, 0.3).drum(0.48, 0.42).bell(D6, 0.5, 1, 0.07);
  },
  ageup: (k: Kit) => {
    k.drum(0, 0.4).drum(0.2, 0.25).drum(0.4, 0.45);
    chord(k, [D4 / 2, A4 / 2, D4], 0, 0.75, 0.09, 'horn');
    chord(k, [G4 / 2, B4 / 2, G4], 0.7, 0.75, 0.09, 'horn');
    k.drum(0.7, 0.4).horn(A4, 1.35, 0.3, 0.12).horn(B4, 1.6, 0.3, 0.12).drum(1.9, 0.55);
    chord(k, [D4 / 2, A4 / 2, D4, FIS5 / 2, A4, D5], 1.9, 2.3, 0.07, 'horn');
    [D5, FIS5, A5, D6, FIS6, A6].forEach((f, i) => k.bell(f, 2 + i * 0.09, 1.4, 0.06));
  },
  rush: (k: Kit) => {
    [D5, E5, FIS5, A5, D6].forEach((f, i) => k.pluck(f, i * 0.055, 0.3, 0.14));
    k.drum(0, 0.35, 110).drum(0.14, 0.3, 125).drum(0.28, 0.42, 110);
  },

  // Meldungen
  event: (k: Kit) => k.bell(A4, 0, 1.3, 0.15).bell(D5, 0.28, 1.5, 0.15),
  error: (k: Kit) => k.tone({ f: 196, dur: 0.12, g: 0.2, type: 'triangle' }).tone({ f: 155, at: 0.1, dur: 0.18, g: 0.2, type: 'triangle' }),
  warn: (k: Kit) => k.horn(E4, 0, 0.2, 0.11).horn(E4 * 0.944, 0.2, 0.45, 0.12),
  coins: (k: Kit) => k.bell(2349, 0, 0.18, 0.1).bell(2794, 0.05, 0.2, 0.09).bell(3136, 0.11, 0.26, 0.09).noise({ f: 6500, q: 3, dur: 0.1, g: 0.05 }),
  battle_win: (k: Kit) => {
    k.noise({ f: 5200, q: 6, dur: 0.25, g: 0.2 }).drum(0, 0.5).drum(0.22, 0.4).drum(0.44, 0.55);
    k.horn(D4, 0.15, 0.2, 0.13).horn(D4, 0.33, 0.14, 0.13).horn(A4, 0.48, 0.35, 0.14);
    chord(k, [D4, FIS5 / 2, A4, D5], 0.8, 1.1, 0.09, 'horn');
  },
  battle_lose: (k: Kit) => {
    k.noise({ f: 4300, q: 6, dur: 0.2, g: 0.16 }).drum(0, 0.5, 70).drum(0.5, 0.42, 62).drum(1, 0.36, 56);
    k.horn(A4 / 2, 0.1, 0.5, 0.14).horn(G4 / 2, 0.5, 0.5, 0.13).horn(174.61, 0.9, 1.1, 0.14);
  },
} satisfies Record<string, (k: Kit) => unknown>;

export type SfxName = keyof typeof SOUNDS;
export const SFX_NAMES = Object.keys(SOUNDS) as SfxName[];

/** Löst einen Klang zur Zeit `at` (Kontextzeit) aus. */
export function playSfx(graph: Graph, name: SfxName, at: number, drift = 1): void {
  SOUNDS[name](new Kit(graph, at, drift));
}
