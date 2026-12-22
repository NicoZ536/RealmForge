import { noiseSource, type Graph } from './graph';

export interface Surroundings { night: number; population: number; menu: boolean }

/** Endlosschleife mit überblendeter Nahtstelle aus einer Erzeugerfunktion. */
function loopBuffer(ctx: BaseAudioContext, seconds: number, rate: number, fill: (data: Float32Array<ArrayBuffer>) => void): AudioBuffer {
  const length = Math.floor(seconds * rate);
  const overlap = Math.floor(rate * 0.4);
  const raw = new Float32Array(length + overlap);
  fill(raw);
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = raw[i] ?? 0;
  for (let i = 0; i < overlap; i++) {
    const x = i / overlap;
    data[i] = (raw[i] ?? 0) * Math.sqrt(x) + (raw[length + i] ?? 0) * Math.sqrt(1 - x);
  }
  return buffer;
}

const VOICES = 9;
/** Stimmengewirr: mehrere Sprecher aus Sägezahn, zwei Formanten und Silbenrhythmus. */
function babble(data: Float32Array<ArrayBuffer>, rate: number): void {
  const random = noiseSource(909);
  const unit = () => (random() + 1) / 2;
  for (let v = 0; v < VOICES; v++) {
    const pitch = 95 + unit() * 130;
    let phase = unit(), level = 0, target = 0, left = 0, talking = false, bend = 1;
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    let c1 = 0, c2 = 0;
    const r = Math.exp((-Math.PI * 110) / rate);
    for (let i = 0; i < data.length; i++) {
      if (left-- <= 0) {
        // Neue Silbe oder Sprechpause.
        if (talking && unit() < 0.16) talking = false;
        else if (!talking && unit() < 0.45) talking = true;
        left = Math.floor(rate * (talking ? 0.09 + unit() * 0.16 : 0.3 + unit() * 0.7));
        target = talking ? 0.35 + unit() * 0.65 : 0;
        bend = 0.92 + unit() * 0.18;
        c1 = 2 * r * Math.cos((2 * Math.PI * (320 + unit() * 430)) / rate);
        c2 = 2 * r * Math.cos((2 * Math.PI * (900 + unit() * 900)) / rate);
      }
      if (left < rate * 0.03) target *= 0.996;
      level += (target - level) * 0.0045;
      phase += (pitch * bend) / rate;
      if (phase >= 1) phase -= 1;
      const x = (phase * 2 - 1) * level * 0.02;
      const y1 = x + c1 * a1 - r * r * a2;
      a2 = a1; a1 = y1;
      const y2 = x + c2 * b1 - r * r * b2;
      b2 = b1; b1 = y2;
      data[i] = (data[i] ?? 0) + y1 * 0.7 + y2 * 0.5;
    }
  }
  // Auf festen Mittelpegel bringen, damit die Mischung nicht von Zufallswerten abhängt.
  const level = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length) || 1;
  for (let i = 0; i < data.length; i++) data[i] = ((data[i] ?? 0) * 0.1) / level;
}

/** Umgebung: Wind, Fluss, Vögel am Tag, Grillen bei Nacht und das Gemurmel der wachsenden Siedlung. */
export class Ambience {
  private readonly graph: Graph;
  private readonly wind: GainNode;
  private readonly river: GainNode;
  private readonly crickets: GainNode;
  private murmur: GainNode | null = null;
  private place: Surroundings = { night: 0, population: 0, menu: true };
  private ready = false;
  private nextBird = 0;
  private nextGust = 0;
  private nextTown = 0;

  constructor(graph: Graph) {
    this.graph = graph;
    const { ctx } = graph;
    const rate = 22050;
    const rustle = loopBuffer(ctx, 5, rate, (data) => {
      const random = noiseSource(31);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        low += (random() - low) * 0.14;
        data[i] = low * 1.6;
      }
    });
    this.wind = this.loop(rustle, 'lowpass', 520, 0.6, 0.85);
    this.river = this.loop(rustle, 'bandpass', 1250, 0.7, 1.13);
    const chirps = loopBuffer(ctx, 3.2, rate, (data) => {
      // Zwei Grillen mit eigenem Takt: kurze Folgen aus drei bis vier Pulsen.
      for (const [f, period, shift] of [[4150, 0.8, 0], [4480, 1.0667, 0.31]] as const) {
        for (let i = 0; i < data.length; i++) {
          const t = i / rate + shift;
          const inside = t % period;
          if (inside > 0.24) continue;
          const pulse = Math.sin((Math.PI * (inside % 0.06)) / 0.06) ** 2;
          data[i] = (data[i] ?? 0) + Math.sin(2 * Math.PI * f * t) * pulse * 0.4;
        }
      }
    });
    this.crickets = this.loop(chirps, 'highpass', 2500, 0.5, 1);
    this.set(this.place, 0);
  }

  private loop(buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number, speed: number): GainNode {
    const { ctx, ambience } = this.graph;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = speed;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(ambience);
    source.start();
    return gain;
  }

  /** 0 bei einer Handvoll Siedler, 1 bei einer Stadt mit einigen Tausend Einwohnern. */
  private get bustle(): number {
    const { population, menu } = this.place;
    return menu ? 0 : Math.min(1, Math.max(0, Math.log10(Math.max(1, population) / 12) / 2.4));
  }

  set(place: Surroundings, now: number): void {
    const before = this.place;
    const same = this.ready && place.menu === before.menu && Math.abs(place.night - before.night) < 0.04 && Math.abs(place.population - before.population) <= before.population * 0.03;
    if (same) return;
    this.ready = true;
    this.place = place;
    const glide = (gain: GainNode, value: number) => gain.gain.setTargetAtTime(value, now, 2.5);
    const day = 1 - place.night;
    glide(this.river, place.menu ? 0.035 : 0.06);
    glide(this.crickets, 0.035 * place.night ** 2);
    const bustle = this.bustle;
    if (!this.murmur && bustle > 0) {
      const { ctx } = this.graph;
      const rate = 16000;
      this.murmur = this.loop(loopBuffer(ctx, 7, rate, (data) => babble(data, rate)), 'lowpass', 1500, 0.5, 1);
    }
    if (this.murmur) glide(this.murmur, bustle * (0.07 + 0.17 * day));
  }

  /** Einzelne Ereignisse vorausplanen: Vogelrufe, Böen, Handwerk. */
  pump(now: number): void {
    if (now >= this.nextGust) {
      const strength = 0.05 + Math.random() * 0.1;
      this.wind.gain.setTargetAtTime(strength, now, 1.8);
      this.nextGust = now + 3 + Math.random() * 6;
    }
    const day = 1 - this.place.night;
    if (now >= this.nextBird) {
      if (day > 0.35) this.bird(now + 0.1);
      // In großen Städten werden Vögel seltener.
      this.nextBird = now + (2 + Math.random() * 6) * (1 + this.bustle);
    }
    if (now >= this.nextTown) {
      if (day > 0.4 && this.bustle > 0.12 && Math.random() < 0.3 + this.bustle * 0.5) this.hammer(now + 0.1);
      this.nextTown = now + 6 + Math.random() * 12;
    }
  }

  private voice(at: number, pan: number): GainNode {
    const { ctx, ambience } = this.graph;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, at);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    out.connect(panner).connect(ambience);
    return out;
  }

  private bird(at: number): void {
    const { ctx } = this.graph;
    const out = this.voice(at, Math.random() * 1.4 - 0.7);
    const osc = ctx.createOscillator();
    osc.connect(out);
    const loud = 0.02 + Math.random() * 0.035;
    const base = 2300 + Math.random() * 1700;
    const kind = Math.floor(Math.random() * 3);
    const count = kind === 0 ? 2 : kind === 1 ? 5 + Math.floor(Math.random() * 5) : 3;
    const length = kind === 0 ? 0.24 : kind === 1 ? 0.07 : 0.13;
    let t = at;
    for (let i = 0; i < count; i++) {
      // Meise (zwei Töne), Triller, fallender Pfiff.
      const [from, to] = kind === 0 ? (i === 0 ? [base * 1.25, base * 1.25] : [base, base * 0.99]) : kind === 1 ? [base * 1.3, base * 0.95] : [base * (1.35 - i * 0.12), base * (1.1 - i * 0.1)];
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.linearRampToValueAtTime(to, t + length);
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(loud, t + length * 0.25);
      out.gain.linearRampToValueAtTime(0, t + length);
      t += length * (kind === 1 ? 1.35 : 1.6);
    }
    osc.start(at);
    osc.stop(t + 0.05);
  }

  /** Ferner Schmiedehammer. */
  private hammer(at: number): void {
    const { ctx } = this.graph;
    const out = this.voice(at, Math.random() - 0.5);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 1500 + Math.random() * 500;
    osc.connect(out);
    const count = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
      const t = at + i * 0.46;
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(0.02 + 0.02 * this.bustle, t + 0.003);
      out.gain.setTargetAtTime(0, t + 0.004, 0.05);
    }
    osc.start(at);
    osc.stop(at + count * 0.46 + 0.3);
  }
}
