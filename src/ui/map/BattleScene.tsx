import { useEffect, useRef } from 'react';
import type { RegionId, TroopId } from '../../game/types';
import { H, W } from '../../gfx/illustrations/kit';
import { FIGURE_H, FIGURE_W, FOOT_X, FOOT_Y, trooper, type Pose, type Team } from './figures';
import { regionScene } from './scenes';
import css from './map.module.css';

export interface BattleCast {
  region: RegionId;
  us: readonly TroopId[];
  foe: readonly TroopId[];
  /** Wie viele Figuren unserer Seite zu Boden gehen. */
  fallen: number;
  victory: boolean;
}

/** Ablauf in Sekunden: Aufmarsch, Ansturm, Handgemenge, Ausgang. */
const T = { march: 0.9, charge: 1.6, clash: 3.2, end: 4.2 } as const;
const TICK = 80;

const calm = (): boolean => document.documentElement.classList.contains('reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const frames = new Map<string, HTMLCanvasElement>();
function frame(id: TroopId, team: Team, pose: Pose): HTMLCanvasElement {
  const key = `${id}/${team}/${pose}`;
  let hit = frames.get(key);
  if (!hit) {
    const p = trooper(id, team, pose);
    hit = document.createElement('canvas');
    hit.width = FIGURE_W;
    hit.height = FIGURE_H;
    hit.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(p.rgba), FIGURE_W, FIGURE_H), 0, 0);
    frames.set(key, hit);
  }
  return hit;
}

const ease = (t: number): number => 1 - (1 - Math.max(0, Math.min(1, t))) ** 2;
const RANGED: ReadonlySet<TroopId> = new Set(['archer', 'battlemage']);

interface Actor { id: TroopId; team: Team; /** Platz in der Reihe, 0 = vorn. */ rank: number; y: number; falls: number | null }
export function cast({ us, foe, fallen, victory }: BattleCast): Actor[] {
  const side = (list: readonly TroopId[], team: Team, down: number): Actor[] => {
    // Nahkämpfer nach vorn, Schützen dahinter
    const line = [...list].sort((a, b) => Number(RANGED.has(a)) - Number(RANGED.has(b)));
    return line.map((id, i) => ({
      id, team, rank: i, y: 72 + ((i * 3) % 5) * 4.6,
      falls: i < down ? T.charge + 0.35 + ((i + 0.5) / Math.max(1, down)) * (T.clash - T.charge - 0.2) : null,
    }));
  };
  const beaten = Math.ceil(foe.length * 0.6);
  return [...side(us, 'us', Math.min(us.length - 1, fallen)), ...side(foe, 'foe', victory ? beaten : Math.floor(foe.length * 0.2))].sort((a, b) => a.y - b.y);
}

/** Malt den Zustand zur Zeit `t`; dieselbe Zeit ergibt immer dasselbe Bild. */
function paint(ctx: CanvasRenderingContext2D, ground: HTMLCanvasElement, actors: readonly Actor[], victory: boolean, t: number): void {
  const beat = Math.floor(t * 6), fight = t > T.charge && t < T.clash;
  ctx.setTransform(1, 0, 0, 1, fight && beat % 3 === 0 ? 1 : 0, 0);
  ctx.drawImage(ground, 0, 0);
  if (fight) ctx.drawImage(ground, 0, 0, 1, H, -1, 0, 1, H);
  const shots: [number, number, boolean][] = [];
  for (const a of actors) {
    const dir = a.team === 'us' ? 1 : -1, ranged = RANGED.has(a.id);
    const hold = 88 - dir * (30 + a.rank * 9.5), front = 88 - dir * ((ranged ? 30 : 10) + a.rank * (ranged ? 9 : 10.5));
    let x = hold - dir * (1 - ease(t / T.march)) * 80;
    if (t > T.march) x = hold + (front - hold) * ease((t - T.march) / (T.charge - T.march));
    let pose: Pose = t < T.charge && t < T.end ? (beat % 2 ? 'step' : 'stand') : 'stand', facing = dir;
    const loses = (a.team === 'us') !== victory;
    if (fight) {
      pose = (beat + a.rank) % 3 === 0 ? 'stand' : 'strike';
      x += dir * ((beat + a.rank) % 3 === 1 ? 2 : 0);
      if (ranged && (beat + a.rank) % 3 === 1) shots.push([x, a.y, dir > 0]);
    }
    if (a.falls !== null && t >= a.falls) pose = 'down';
    else if (t >= T.clash) {
      const u = (t - T.clash) / (T.end - T.clash);
      if (loses) { facing = -dir; x -= dir * ease(u) * (a.team === 'foe' ? 120 : 44); pose = u < 1 ? (beat % 2 ? 'step' : 'stand') : 'stand'; } else pose = u < 1 && beat % 2 ? 'strike' : 'stand';
    }
    ctx.save();
    ctx.translate(Math.round(x), Math.round(a.y + 14));
    if (facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(frame(a.id, a.team, pose), -FOOT_X, -FOOT_Y);
    ctx.restore();
  }
  // Pfeile und Zauber ziehen quer über das Feld
  for (const [x, y, right] of shots) {
    const at = x + (right ? 1 : -1) * (22 + ((t * 6) % 1) * 34);
    ctx.fillStyle = right ? '#fff6d8' : '#ffb38a';
    ctx.fillRect(Math.round(at), Math.round(y - 6), 7, 1);
  }
  if (fight) {
    for (let i = 0; i < 5; i++) {
      const k = (beat * 7 + i * 13) % 29, sx = 78 + k * 0.7, sy = 62 + ((beat * 5 + i * 11) % 23), r = 1 + ((beat + i) % 3);
      ctx.fillStyle = i % 2 ? '#fff6c8' : '#ffd05a';
      ctx.fillRect(Math.round(sx) - r, Math.round(sy), r * 2 + 1, 1);
      ctx.fillRect(Math.round(sx), Math.round(sy) - r, 1, r * 2 + 1);
    }
    ctx.fillStyle = 'rgba(232,212,170,0.5)';
    for (let i = 0; i < 9; i++) { const u = (t * 1.6 + i / 9) % 1; ctx.fillRect(Math.round(60 + i * 7 + Math.sin(i * 9) * 6), Math.round(92 - u * 11), 3 + (i % 3), 2); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Kleines Schlachtbild. `skip` springt sofort zum Ausgang; `onEnd` meldet das Ende einmal. */
export function BattleScene({ battle, skip, onEnd, label }: { battle: BattleCast; skip: boolean; onEnd: () => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null), end = useRef(onEnd), first = useRef(battle);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) { end.current(); return undefined; }
    const { region, victory } = first.current, scene = regionScene(region, true), ground = document.createElement('canvas');
    ground.width = W;
    ground.height = H;
    ground.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(scene.rgba), W, H), 0, 0);
    const actors = cast(first.current), start = performance.now();
    if (skip || calm()) { paint(ctx, ground, actors, victory, T.end); end.current(); return undefined; }
    paint(ctx, ground, actors, victory, 0);
    const timer = setInterval(() => {
      const t = Math.min(T.end, (performance.now() - start) / 1000);
      paint(ctx, ground, actors, victory, t);
      if (t >= T.end) { clearInterval(timer); end.current(); }
    }, TICK);
    return () => clearInterval(timer);
  }, [skip]);
  return <canvas ref={ref} width={W} height={H} className={css.battle} role="img" aria-label={label} />;
}
