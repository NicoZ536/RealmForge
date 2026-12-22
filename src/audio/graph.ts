/** Mischpult: drei Busse mit gemeinsamem Hall, dahinter Summenregler und Begrenzer. */
export interface Graph {
  ctx: BaseAudioContext;
  sfx: GainNode;
  music: GainNode;
  ambience: GainNode;
  /** Halleingang; Instrumente schicken einen Anteil hierher. */
  reverb: GainNode;
  /** Ein Sekunde weißes Rauschen, gemeinsam genutzt. */
  noise: AudioBuffer;
}

/** Wiederholbares Rauschen in [-1, 1] – nur für Klang, nie für Spiellogik. */
export function noiseSource(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = Math.imul(s, 1664525) + 1013904223 | 0;
    return s / 2147483648;
  };
}

function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 1.5;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    const random = noiseSource(11 + channel * 97);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Höhen verklingen im Raum schneller als Tiefen.
      const damping = 0.55 - 0.42 * t;
      low += (random() - low) * damping;
      data[i] = low * (1 - t) ** 3.2 * (i < 300 ? i / 300 : 1);
    }
  }
  return buffer;
}

export function buildGraph(ctx: BaseAudioContext): Graph {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 6;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  // Reserve gegen Spitzen, die schneller sind als der Begrenzer.
  const ceiling = ctx.createGain();
  ceiling.gain.value = 0.8;
  limiter.connect(ceiling).connect(ctx.destination);

  const bus = () => {
    const gain = ctx.createGain();
    gain.connect(limiter);
    return gain;
  };
  const sfx = bus(), music = bus(), ambience = bus();
  const reverb = ctx.createGain();
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  // Der Hall gehört klanglich zur Musik und folgt deren Lautstärke.
  reverb.connect(room).connect(music);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const random = noiseSource(4242);
  noise.getChannelData(0).forEach((_, i, data) => { data[i] = random(); });
  return { ctx, sfx, music, ambience, reverb, noise };
}
