/**
 * Partikel in Weltpixeln mit festem Speicher (keine Allokationen im Betrieb).
 *   emit(kind, x, y, z)            einzelner Partikel ab Bodenpunkt (x, y) in Höhe z
 *   burst(kind, x, y, z)           fertige Effekte (Blätter, Splitter, Münzen, Baustaub, Festkonfetti …)
 *   update(dt); draw(ctx, false)   normale Partikel; draw(ctx, true) leuchtende (nach der Nachtabdunklung)
 */
export type ParticleKind = 'smoke' | 'spark' | 'sparkle' | 'leaf' | 'chip' | 'dust' | 'coin' | 'berry' | 'clay' | 'straw' | 'confetti' | 'magic' | 'drop' | 'soot';

export type BurstKind = 'wood' | 'stone' | 'food' | 'gold' | 'clay' | 'fiber' | 'build' | 'upgrade' | 'coins' | 'confetti' | 'magic' | 'dust' | 'cheer';

interface KindDef {
  colors: readonly string[];
  /** Lebensdauer in Sekunden [min, max]. */
  life: readonly [number, number];
  gravity: number;
  drag: number;
  speed: number;
  lift: readonly [number, number];
  size: number;
  grow: number;
  lit: boolean;
  bounce: boolean;
  /** Abtrift nach rechts in Pixeln je Sekunde. */
  wind: number;
}

const base: KindDef = { colors: ['#fff'], life: [0.5, 0.9], gravity: 160, drag: 1.2, speed: 34, lift: [30, 70], size: 1, grow: 0, lit: false, bounce: true, wind: 0 };

const KINDS: Record<ParticleKind, KindDef> = {
  smoke: { ...base, colors: ['#e9e6ee', '#d9d5e0', '#c5c0d0'], life: [1.9, 3.1], gravity: -4, drag: 0.3, speed: 2, lift: [8, 13], size: 2, grow: 1.7, bounce: false, wind: 3.4 },
  spark: { ...base, colors: ['#fff3b0', '#ffc24a', '#ff8b3d'], life: [0.35, 0.8], speed: 22, lift: [24, 60], lit: true },
  sparkle: { ...base, colors: ['#ffffff', '#bff4ff', '#d7b8ff', '#fff0a8'], life: [0.7, 1.3], gravity: -6, drag: 1, speed: 5, lift: [4, 12], lit: true, bounce: false },
  leaf: { ...base, colors: ['#6fae48', '#8cc458', '#4c8a3a', '#b9d468'], life: [0.8, 1.5], gravity: 46, drag: 2.4, speed: 40, lift: [16, 44], size: 2 },
  chip: { ...base, colors: ['#c4beb2', '#948d86', '#dcd7cc', '#756f6b'], speed: 42, lift: [38, 84], size: 2 },
  dust: { ...base, colors: ['#d8c39a', '#c4ac80', '#e6d7b4'], life: [0.5, 1.1], gravity: 6, drag: 2.6, speed: 40, lift: [4, 18], size: 2, grow: 2.2, bounce: false },
  coin: { ...base, colors: ['#ffe28a', '#f4bd3c', '#d9952a', '#fff6c8'], speed: 34, lift: [64, 112], gravity: 210, size: 2 },
  berry: { ...base, colors: ['#d8344c', '#f0647a', '#6fae48', '#a81f3a'], speed: 34, lift: [34, 74], size: 2 },
  clay: { ...base, colors: ['#c4713f', '#a2572f', '#df9360'], speed: 34, lift: [34, 70], size: 2 },
  straw: { ...base, colors: ['#d6c465', '#9db356', '#8fa9f0', '#efe39a'], gravity: 90, drag: 2, speed: 38, lift: [26, 58] },
  confetti: { ...base, colors: ['#f2c14e', '#e4572e', '#5fa8d3', '#7cc36a', '#c79bf2', '#ffffff'], life: [1.3, 2.4], gravity: 64, drag: 1.5, speed: 62, lift: [70, 140], size: 2 },
  magic: { ...base, colors: ['#c9a2ff', '#8f6bff', '#8ff0ff', '#ffffff'], life: [0.7, 1.5], gravity: -18, drag: 1.7, speed: 40, lift: [10, 40], lit: true, bounce: false },
  drop: { ...base, colors: ['#cdeefb', '#7fc4e4'], life: [0.3, 0.6], speed: 20, lift: [28, 50] },
  soot: { ...base, colors: ['#4b4552', '#5e5764', '#38323f'], life: [3.2, 5.2], gravity: -3, drag: 0.2, speed: 3, lift: [12, 18], size: 5, grow: 4, bounce: false, wind: 5 },
};
const NAMES = Object.keys(KINDS) as ParticleKind[];
const DEFS = NAMES.map((k) => KINDS[k]);

const BURSTS: Record<BurstKind, readonly (readonly [ParticleKind, number])[]> = {
  wood: [['leaf', 8], ['chip', 0]],
  stone: [['chip', 8], ['dust', 3], ['spark', 2]],
  food: [['berry', 6], ['leaf', 4]],
  gold: [['coin', 9], ['sparkle', 4]],
  clay: [['clay', 9], ['dust', 2]],
  fiber: [['straw', 10]],
  build: [['dust', 22], ['chip', 8], ['sparkle', 6]],
  upgrade: [['sparkle', 16], ['confetti', 16], ['dust', 12]],
  coins: [['coin', 18], ['sparkle', 6]],
  confetti: [['confetti', 46]],
  magic: [['magic', 24]],
  dust: [['dust', 10]],
  cheer: [['confetti', 10], ['sparkle', 8]],
};

const CAP = 420;

export class Particles {
  private readonly x = new Float32Array(CAP);
  private readonly y = new Float32Array(CAP);
  private readonly z = new Float32Array(CAP);
  private readonly vx = new Float32Array(CAP);
  private readonly vy = new Float32Array(CAP);
  private readonly vz = new Float32Array(CAP);
  private readonly life = new Float32Array(CAP);
  private readonly max = new Float32Array(CAP);
  private readonly kind = new Uint8Array(CAP);
  private readonly tone = new Uint8Array(CAP);
  private next = 0;
  private alive = 0;

  get active(): boolean { return this.alive > 0; }

  emit(kind: ParticleKind, x: number, y: number, z: number, spread = 1): void {
    const k = NAMES.indexOf(kind), def = DEFS[k]!;
    const i = this.next;
    this.next = (this.next + 1) % CAP;
    const a = Math.random() * Math.PI * 2, s = def.speed * (0.25 + Math.random() * 0.75) * spread;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = Math.cos(a) * s;
    this.vy[i] = Math.sin(a) * s * 0.5;
    this.vz[i] = def.lift[0] + Math.random() * (def.lift[1] - def.lift[0]);
    this.max[i] = this.life[i] = def.life[0] + Math.random() * (def.life[1] - def.life[0]);
    this.kind[i] = k;
    this.tone[i] = Math.floor(Math.random() * def.colors.length);
    this.alive++;
  }

  burst(kind: BurstKind, x: number, y: number, z = 8, scale = 1): void {
    for (const [name, count] of BURSTS[kind]) {
      const n = Math.round(count * scale);
      for (let i = 0; i < n; i++) this.emit(name, x + (Math.random() - 0.5) * 8 * scale, y + (Math.random() - 0.5) * 4 * scale, z * (0.6 + Math.random() * 0.7), Math.sqrt(scale));
    }
  }

  update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < CAP; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) continue;
      alive++;
      const def = DEFS[this.kind[i]!]!;
      const drag = Math.exp(-def.drag * dt);
      this.vx[i]! *= drag;
      this.vy[i]! *= drag;
      this.vz[i]! -= def.gravity * dt;
      this.x[i]! += (this.vx[i]! + def.wind) * dt;
      this.y[i]! += this.vy[i]! * dt;
      this.z[i]! += this.vz[i]! * dt;
      if (this.z[i]! < 0) {
        this.z[i] = 0;
        if (def.bounce) {
          this.vz[i] = Math.abs(this.vz[i]!) * 0.32;
          this.vx[i]! *= 0.5;
          this.vy[i]! *= 0.5;
        }
      }
    }
    this.alive = alive;
  }

  /** Zeichnet in Weltkoordinaten; der Kontext ist bereits verschoben. */
  draw(ctx: CanvasRenderingContext2D, lit: boolean): void {
    if (this.alive === 0) return;
    for (let i = 0; i < CAP; i++) {
      const life = this.life[i]!;
      if (life <= 0) continue;
      const def = DEFS[this.kind[i]!]!;
      if (def.lit !== lit) continue;
      const t = life / this.max[i]!;
      const px = Math.round(this.x[i]!), py = Math.round(this.y[i]! - this.z[i]!);
      ctx.fillStyle = def.colors[this.tone[i]!]!;
      if (def.grow > 0) {
        const r = Math.round(def.size + (1 - t) * def.grow * 2);
        ctx.globalAlpha = Math.min(1, t * 1.5) * 0.5;
        ctx.fillRect(px - (r >> 1), py - (r >> 1) + 1, r, Math.max(1, r - 2));
        if (r > 2) ctx.fillRect(px - (r >> 1) + 1, py - (r >> 1), r - 2, r);
      } else if (def.lit) {
        ctx.globalAlpha = Math.min(1, t * 2);
        ctx.fillRect(px, py, 1, 1);
        // Funkeln: kurz aufblitzendes Kreuz in der Lebensmitte.
        if (t > 0.35 && t < 0.65 && this.tone[i] !== 1) {
          ctx.fillRect(px - 1, py, 3, 1);
          ctx.fillRect(px, py - 1, 1, 3);
        }
      } else {
        ctx.globalAlpha = Math.min(1, t * 3);
        // Flache Teilchen trudeln: abwechselnd breit und hochkant.
        const flip = def.size > 1 && ((life * 9) | 0) % 2 === 0;
        ctx.fillRect(px, py, flip ? 1 : def.size, def.size > 1 && !flip ? def.size - 1 : def.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.life.fill(0);
    this.alive = 0;
  }
}
