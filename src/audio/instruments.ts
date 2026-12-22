/** Instrumente der Musik. Zupf- und Schlaginstrumente werden einmal berechnet und dann nur noch abgespielt. */
import { noiseSource, type Graph } from './graph';

export type VoiceId = 'lute' | 'harp' | 'flute' | 'flute2' | 'viol' | 'drone' | 'bell' | 'dum' | 'tek' | 'jingle';

export const midiToFreq = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

const RATE = 32000;
/** Ein Klangpuffer je drei Halbtöne; dazwischen wird umgestimmt. */
const SPACING = 3;

interface PluckTone { seconds: number; /** Dämpfung der Höhen 0..0.5 */ damping: number; decay: number; softness: number; position: number }
const TONES: Record<'lute' | 'harp', PluckTone> = {
  lute: { seconds: 2.4, damping: 0.5, decay: 3.2, softness: 0.5, position: 0.21 },
  harp: { seconds: 3.4, damping: 0.3, decay: 5, softness: 0.22, position: 0.42 },
};

/** Karplus-Strong: angezupfte Saite aus gefiltertem Rauschen in einer Verzögerungsschleife. */
export function renderPluck(freq: number, tone: PluckTone, rate = RATE): { data: Float32Array<ArrayBuffer>; freq: number } {
  const period = Math.max(2, Math.floor(rate / freq - tone.damping));
  const length = Math.floor(rate * tone.seconds);
  const data = new Float32Array(length);
  const random = noiseSource(Math.round(freq * 31));
  const burst = new Float32Array(period);
  let low = 0;
  for (let i = 0; i < period; i++) {
    low += (random() - low) * tone.softness;
    burst[i] = low;
  }
  // Zupfstelle: löscht Teiltöne wie bei einer echten Saite; danach Gleichanteil entfernen.
  const offset = Math.max(1, Math.floor(period * tone.position));
  const plucked = burst.map((v, i) => v - (burst[(i + period - offset) % period] ?? 0));
  const mean = plucked.reduce((s, v) => s + v, 0) / period;
  const loss = 10 ** ((-3 * period) / (rate * tone.decay));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const v = i < period
      ? (plucked[i] ?? 0) - mean
      : loss * ((1 - tone.damping) * (data[i - period] ?? 0) + tone.damping * (data[i - period - 1] ?? 0));
    data[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const fade = Math.floor(rate * 0.08);
  for (let i = 0; i < length; i++) data[i] = ((data[i] ?? 0) / (peak || 1)) * Math.min(1, (length - i) / fade, (i + 1) / 24);
  return { data, freq: rate / (period + tone.damping) };
}

function renderDrum(kind: 'dum' | 'tek' | 'jingle'): Float32Array<ArrayBuffer> {
  const seconds = kind === 'dum' ? 0.55 : kind === 'tek' ? 0.16 : 0.2;
  const data = new Float32Array(Math.floor(RATE * seconds));
  const random = noiseSource(kind.length * 77);
  let phase = 0, low = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / RATE;
    const n = random();
    if (kind === 'dum') {
      phase += (2 * Math.PI * (68 + 60 * Math.exp(-t * 38))) / RATE;
      low += (n - low) * 0.12;
      data[i] = Math.sin(phase) * Math.exp(-t * 8.5) * 0.9 + low * Math.exp(-t * 45) * 0.8;
    } else if (kind === 'tek') {
      low += (n - low) * 0.45;
      data[i] = (n - low) * Math.exp(-t * 60) * 0.7 + Math.sin(2 * Math.PI * 330 * t) * Math.exp(-t * 48) * 0.5;
    } else {
      const ring = [5230, 6470, 7810, 9140].reduce((s, f, k) => s + Math.sin(2 * Math.PI * f * t + k), 0) / 4;
      data[i] = (ring * 0.7 + n * 0.3) * Math.exp(-t * 26);
    }
    data[i] = (data[i] ?? 0) * Math.min(1, i / 20, (data.length - i) / 200);
  }
  return data;
}

/** Grundlautstärke, Hallanteil und Position im Stereobild. */
const MIX: Record<VoiceId, { gain: number; wet: number; pan: number }> = {
  lute: { gain: 0.34, wet: 0.3, pan: -0.18 },
  harp: { gain: 0.3, wet: 0.45, pan: 0.28 },
  flute: { gain: 0.15, wet: 0.5, pan: 0.1 },
  flute2: { gain: 0.1, wet: 0.5, pan: -0.32 },
  viol: { gain: 0.045, wet: 0.45, pan: -0.1 },
  drone: { gain: 0.05, wet: 0.25, pan: 0 },
  bell: { gain: 0.06, wet: 0.6, pan: 0.35 },
  dum: { gain: 0.42, wet: 0.18, pan: 0 },
  tek: { gain: 0.2, wet: 0.25, pan: 0.12 },
  jingle: { gain: 0.09, wet: 0.3, pan: 0.25 },
};

export interface NoteEvent { voice: VoiceId; midi: number; /** Kontextzeit */ at: number; /** Sekunden */ dur: number; /** 0..1 */ vel: number }

/** Ausgänge eines laufenden Stücks: Direktklang und Hallanteil. */
export interface PieceOutput { dry: GainNode; send: GainNode; strips: Map<VoiceId, GainNode> }

export class Band {
  private readonly graph: Graph;
  private readonly buffers = new Map<string, { buffer: AudioBuffer; freq: number }>();
  private readonly fluteWave: PeriodicWave;
  private strips: Map<VoiceId, GainNode> | null = null;

  constructor(graph: Graph) {
    this.graph = graph;
    this.fluteWave = graph.ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.28, 0.12, 0.04, 0.02]));
  }

  /** Eröffnet einen Satz neuer Kanäle für ein Stück, damit es als Ganzes ausgeblendet werden kann. */
  openPiece(): PieceOutput {
    const { ctx, music, reverb } = this.graph;
    const dry = ctx.createGain();
    const send = ctx.createGain();
    dry.connect(music);
    send.connect(reverb);
    const strips = new Map<VoiceId, GainNode>();
    for (const [id, mix] of Object.entries(MIX) as [VoiceId, (typeof MIX)[VoiceId]][]) {
      const strip = ctx.createGain();
      strip.gain.value = mix.gain;
      const pan = ctx.createStereoPanner();
      pan.pan.value = mix.pan;
      const wet = ctx.createGain();
      wet.gain.value = mix.wet;
      strip.connect(pan);
      pan.connect(dry);
      pan.connect(wet).connect(send);
      strips.set(id, strip);
    }
    this.strips = strips;
    return { dry, send, strips };
  }

  closePiece(piece: PieceOutput, fade: number): void {
    const t = this.graph.ctx.currentTime;
    for (const { gain } of [piece.dry, piece.send]) {
      gain.setValueAtTime(gain.value, t);
      gain.linearRampToValueAtTime(0, t + fade);
    }
    setTimeout(() => { piece.dry.disconnect(); piece.send.disconnect(); }, fade * 1000 + 500);
    if (this.strips === piece.strips) this.strips = null;
  }

  private sample(kind: 'lute' | 'harp', midi: number): { buffer: AudioBuffer; freq: number } {
    const root = Math.round(midi / SPACING) * SPACING;
    const key = `${kind}${root}`;
    let entry = this.buffers.get(key);
    if (!entry) {
      const { data, freq } = renderPluck(midiToFreq(root), TONES[kind]);
      const buffer = this.graph.ctx.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data, 0);
      entry = { buffer, freq };
      this.buffers.set(key, entry);
    }
    return entry;
  }

  private drum(kind: 'dum' | 'tek' | 'jingle'): AudioBuffer {
    let entry = this.buffers.get(kind);
    if (!entry) {
      const data = renderDrum(kind);
      const buffer = this.graph.ctx.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data, 0);
      entry = { buffer, freq: 1 };
      this.buffers.set(kind, entry);
    }
    return entry.buffer;
  }

  play(note: NoteEvent): void {
    const strip = this.strips?.get(note.voice);
    if (!strip) return;
    const { voice } = note;
    if (voice === 'lute' || voice === 'harp') this.pluck(voice, note, strip);
    else if (voice === 'dum' || voice === 'tek' || voice === 'jingle') this.shot(this.drum(voice), 1, note, strip);
    else if (voice === 'bell') this.bell(note, strip);
    else if (voice === 'viol' || voice === 'drone') this.bowed(note, strip);
    else this.flute(note, strip);
  }

  private pluck(kind: 'lute' | 'harp', note: NoteEvent, out: AudioNode): void {
    const { buffer, freq } = this.sample(kind, note.midi);
    const { ctx } = this.graph;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = midiToFreq(note.midi) / freq;
    const gain = ctx.createGain();
    // Die Saite klingt etwas über den Notenwert hinaus und wird dann sanft gedämpft.
    const end = note.at + Math.min(tail(buffer, source), note.dur + (kind === 'harp' ? 1.6 : 0.7));
    gain.gain.setValueAtTime(note.vel, note.at);
    gain.gain.setValueAtTime(note.vel, Math.max(note.at, end - 0.35));
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(out);
    source.start(note.at);
    source.stop(end + 0.02);
  }

  private shot(buffer: AudioBuffer, rate: number, note: NoteEvent, out: AudioNode): void {
    const { ctx } = this.graph;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = note.vel;
    source.connect(gain).connect(out);
    source.start(note.at);
  }

  private flute(note: NoteEvent, out: AudioNode): void {
    const { ctx, noise } = this.graph;
    const freq = midiToFreq(note.midi);
    const { at } = note;
    const end = at + Math.max(0.12, note.dur * 0.94);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.fluteWave);
    // Kleiner Anblasbogen von unten.
    osc.frequency.setValueAtTime(freq * 0.988, at);
    osc.frequency.linearRampToValueAtTime(freq, at + 0.05);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(note.vel, at + 0.055);
    gain.gain.linearRampToValueAtTime(note.vel * 0.82, Math.max(at + 0.06, end - 0.06));
    gain.gain.linearRampToValueAtTime(0, end + 0.05);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(end + 0.08);
    if (note.dur > 0.45) {
      const vibrato = ctx.createOscillator();
      vibrato.frequency.value = 5.1;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, at + 0.18);
      depth.gain.linearRampToValueAtTime(freq * 0.006, at + 0.5);
      vibrato.connect(depth).connect(osc.frequency);
      vibrato.start(at + 0.18);
      vibrato.stop(end + 0.08);
    }
    const breath = ctx.createBufferSource();
    breath.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = Math.min(9000, freq * 2.6);
    filter.Q.value = 1.2;
    const puff = ctx.createGain();
    puff.gain.setValueAtTime(note.vel * 0.22, at);
    puff.gain.exponentialRampToValueAtTime(note.vel * 0.02, at + 0.12);
    puff.gain.linearRampToValueAtTime(0, Math.min(end, at + 0.8));
    breath.connect(filter).connect(puff).connect(out);
    breath.start(at, 0, Math.min(note.dur, 0.8));
  }

  /** Gestrichene Klänge: Fidel-Flächen und Bordun. */
  private bowed(note: NoteEvent, out: AudioNode): void {
    const { ctx } = this.graph;
    const freq = midiToFreq(note.midi);
    const { at } = note;
    const drone = note.voice === 'drone';
    const attack = Math.min(drone ? 1.2 : 0.28, note.dur * 0.35);
    const end = at + note.dur;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = drone ? Math.max(380, freq * 3) : Math.min(2600, freq * 3.6);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(note.vel, at + attack);
    gain.gain.setValueAtTime(note.vel, Math.max(at + attack, end - 0.12));
    gain.gain.linearRampToValueAtTime(0, end + 0.3);
    for (const detune of [-5, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(at);
      osc.stop(end + 0.35);
    }
    filter.connect(gain).connect(out);
  }

  private bell(note: NoteEvent, out: AudioNode): void {
    const { ctx } = this.graph;
    const freq = midiToFreq(note.midi);
    for (const [ratio, level, seconds] of [[1, 1, 1.4], [2.76, 0.3, 0.7]] as const) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * ratio;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, note.at);
      gain.gain.linearRampToValueAtTime(note.vel * level, note.at + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, note.at + seconds);
      osc.connect(gain).connect(out);
      osc.start(note.at);
      osc.stop(note.at + seconds + 0.02);
    }
  }
}

const tail = (buffer: AudioBuffer, source: AudioBufferSourceNode): number => buffer.duration / source.playbackRate.value;
