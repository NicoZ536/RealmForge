import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { RESOURCE_MAP } from '../../game/data/resources';
import { entries } from '../../game/engine/resources';
import type { ClaimedReward } from '../../game/systems/quests';
import { Particles, type BurstKind } from '../../gfx/particles';
import { short } from '../../utils/format';
import { Icon } from '../kit';
import s from './celebration.module.css';

/** Ein Partikelpixel misst so viele CSS-Pixel. */
const ZOOM = 3;
const SHOWN_MS = 1700;
/** Halbe Breite der Anzeige; hält sie innerhalb des Bildschirms. */
const HALF = 118;

interface Popup { id: number; x: number; y: number; stamp: string | null; gains: { icon: string; text: string }[] }
export interface CelebrateOptions { stamp?: string; reward?: ClaimedReward; /** Freie Zeilen, z. B. Boni. */ gains?: { icon: string; text: string }[]; bursts?: readonly BurstKind[] }

const isCalm = () => document.documentElement.classList.contains('reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const rewardLines = (reward: ClaimedReward): Popup['gains'] => [
  ...entries(reward.resources).filter(([, n]) => n >= 1).map(([res, n]) => ({ icon: `res:${res}`, text: `+${short(n)} ${RESOURCE_MAP[res].name}` })),
  ...(reward.xp > 0 ? [{ icon: 'ui:level', text: `+${short(reward.xp)} Erfahrung` }] : []),
];

/**
 * Rückmeldung beim Einsammeln: Stempel, aufsteigende Mengen und Pixelpartikel an der angetippten Stelle.
 * `layer` einmal rendern, `celebrate(element, …)` aus dem Ereignisbehandler aufrufen. Bei reduzierter
 * Bewegung bleiben Stempel und Mengen ruhig stehen, Partikel entfallen.
 */
export function useCelebration(): { layer: ReactNode; celebrate: (from: DOMRect, options: CelebrateOptions) => void } {
  const [popups, setPopups] = useState<readonly Popup[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particles | null>(null);
  const frame = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const nextId = useRef(1);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      cancelAnimationFrame(frame.current);
      for (const timer of pending) clearTimeout(timer);
    };
  }, []);

  const animate = useCallback(() => {
    cancelAnimationFrame(frame.current);
    let last = performance.now();
    const step = (now: number) => {
      const el = canvas.current, ctx = el?.getContext('2d'), p = particles.current;
      if (!el || !ctx || !p) return;
      const width = Math.ceil(innerWidth / ZOOM), height = Math.ceil(innerHeight / ZOOM);
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
      p.update(Math.min(0.05, (now - last) / 1000));
      last = now;
      ctx.clearRect(0, 0, width, height);
      p.draw(ctx, false);
      p.draw(ctx, true);
      if (p.active) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);

  const celebrate = useCallback((from: DOMRect, { stamp, reward, gains, bursts = ['coins', 'confetti'] }: CelebrateOptions) => {
    const x = from.left + from.width / 2, y = from.top + from.height / 2;
    const popup: Popup = {
      id: nextId.current++, stamp: stamp ?? null, gains: [...(reward ? rewardLines(reward) : []), ...(gains ?? [])].slice(0, 6),
      x: Math.max(HALF, Math.min(innerWidth - HALF, x)), y: Math.max(150, Math.min(innerHeight - 60, y)),
    };
    setPopups((list) => [...list.slice(-2), popup]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setPopups((list) => list.filter((p) => p.id !== popup.id));
    }, SHOWN_MS);
    timers.current.add(timer);
    if (isCalm()) return;
    particles.current ??= new Particles();
    for (const kind of bursts) particles.current.burst(kind, x / ZOOM, y / ZOOM + 6, 8);
    animate();
  }, [animate]);

  const layer = createPortal(
    <div className={s.layer}>
      <canvas ref={canvas} className={s.sparks} aria-hidden />
      <div role="status">
        {popups.map((p) => (
          <div key={p.id} className={s.popup} style={{ left: p.x, top: p.y }}>
            {p.stamp && <span className={s.stamp}>{p.stamp}</span>}
            {p.gains.length > 0 && (
              <ul className={s.gains}>
                {p.gains.map((g, i) => <li key={g.text} style={{ animationDelay: `${i * 70}ms` }}><Icon name={g.icon} size={24} />{g.text}</li>)}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
  return { layer, celebrate };
}
