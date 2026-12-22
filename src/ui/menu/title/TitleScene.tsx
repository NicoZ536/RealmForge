import { useEffect, useRef } from 'react';
import type { PixelRaster } from '../../../gfx/pixel';
import { context, createCanvas, pixelsToCanvas } from '../../../gfx/sprites';
import { calm } from '../../kit';
import { CHIMNEYS, MOODS, RIVER, TITLE_H, TITLE_W, dayPart, paintTitle, type DayPart, type TitleLayers } from './paint';
import styles from './title.module.css';

/** Fertige Ebenen als Zeichenflächen; bleiben für die nächste Rückkehr ins Menü erhalten. */
interface Stage {
  part: DayPart;
  back: HTMLCanvasElement;
  land: HTMLCanvasElement;
  clouds: { image: HTMLCanvasElement; y: number; speed: number; start: number }[];
  mill: { frames: HTMLCanvasElement[]; x: number; y: number };
}
let ready: Stage | null = null;

const toCanvas = (r: PixelRaster): HTMLCanvasElement => pixelsToCanvas(new Uint8ClampedArray(r.rgba), r.width, r.height);
const toStage = (l: TitleLayers): Stage => ({
  part: l.part, back: toCanvas(l.back), land: toCanvas(l.land),
  clouds: l.clouds.map((c) => ({ ...c, image: toCanvas(c.image) })),
  mill: { ...l.mill, frames: l.mill.frames.map(toCanvas) },
});

const FRAME_MS = 60;
const CLOUD_SPAN = TITLE_W + 130;
/** Pseudozufall je Objekt; die Bewegung hängt nur von der Zeit ab. */
const spread = (i: number, k: number): number => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1;

function draw(ctx: CanvasRenderingContext2D, stage: Stage, t: number): void {
  const mood = MOODS[stage.part];
  ctx.globalAlpha = 1;
  ctx.drawImage(stage.back, 0, 0);
  if (mood.lit > 0.9) {
    // Einzelne Sterne funkeln.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 14; i++) {
      const glint = Math.sin(t * (0.7 + spread(i, 1)) + i * 2.4);
      if (glint < 0.6) continue;
      ctx.globalAlpha = (glint - 0.6) * 2;
      const x = Math.floor(spread(i, 2) * TITLE_W), y = Math.floor(30 + spread(i, 3) * 150);
      ctx.fillRect(x, y, 1, 1);
      ctx.globalAlpha *= 0.4;
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
    ctx.globalAlpha = 1;
  }
  for (const c of stage.clouds) ctx.drawImage(c.image, Math.round(((c.start + t * c.speed) % CLOUD_SPAN) - 110), c.y);
  if (mood.lit < 0.9) birds(ctx, t);
  ctx.drawImage(stage.land, 0, 0);
  ctx.drawImage(stage.mill.frames[Math.floor(t * 6) % stage.mill.frames.length]!, stage.mill.x, stage.mill.y);
  smoke(ctx, t, stage.part);
  water(ctx, t, mood.glint);
  if (mood.lit > 0.5) fireflies(ctx, t);
  ctx.globalAlpha = 1;
}

function birds(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#2b2350';
  ctx.globalAlpha = 0.7;
  for (let i = 0; i < 5; i++) {
    const x = Math.round(((t * 7 + spread(i, 4) * 26 + i * 11) % (TITLE_W + 160)) - 30);
    const y = Math.round(158 + i * 4 + Math.sin(t * 0.6 + i) * 5), up = Math.floor(t * 5 + i * 1.7) % 3;
    ctx.fillRect(x, y, 1, 1);
    for (const s of [-1, 1]) {
      ctx.fillRect(x + s, y - (up === 0 ? 1 : 0), 1, 1);
      ctx.fillRect(x + 2 * s, y - (up === 0 ? 2 : up === 1 ? 0 : -1), 1, 1);
    }
  }
}

function smoke(ctx: CanvasRenderingContext2D, t: number, part: DayPart): void {
  ctx.fillStyle = part === 'night' ? '#7f88b8' : part === 'day' ? '#f2f0f4' : '#ecd2cc';
  CHIMNEYS.forEach(([x, y], n) => {
    for (let i = 0; i < 7; i++) {
      const life = (t * 0.17 + i / 7 + n * 0.31) % 1, size = Math.round(2 + life * 4);
      ctx.globalAlpha = (1 - life) * 0.55 * Math.min(1, life * 8);
      const px = Math.round(x + life * life * 15 + Math.sin(life * 7 + i * 1.7 + n) * 2 - size / 2), py = Math.round(y - life * 34 - size / 2);
      ctx.fillRect(px + 1, py, size - 1, size);
      ctx.fillRect(px, py + 1, size + 1, Math.max(1, size - 2));
    }
  });
}

function water(ctx: CanvasRenderingContext2D, t: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 34; i++) {
    const phase = t * (0.35 + spread(i, 5) * 0.4) + spread(i, 6), life = phase % 1, turn = Math.floor(phase);
    const x = Math.floor(spread(i + turn * 7, 7) * TITLE_W), y = Math.floor(RIVER.top + 6 + spread(i + turn * 5, 8) * (RIVER.bottom - RIVER.top - 11));
    // Die Brücke bleibt trocken.
    if (x > 104 && x < 158) continue;
    ctx.globalAlpha = Math.sin(life * Math.PI) * 0.75;
    ctx.fillRect(x + Math.floor(life * 5), y, 3 + (i % 5), 1);
  }
}

function fireflies(ctx: CanvasRenderingContext2D, t: number): void {
  for (let i = 0; i < 14; i++) {
    const pulse = Math.sin(t * (0.8 + spread(i, 9) * 0.8) + i * 1.9);
    if (pulse < 0) continue;
    const x = Math.round(30 + spread(i, 10) * 204 + Math.sin(t * 0.4 + i) * 9), y = Math.round(378 + spread(i, 11) * 56 + Math.cos(t * 0.5 + i * 2) * 5);
    ctx.fillStyle = '#ffe27a';
    ctx.globalAlpha = pulse * 0.25;
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.globalAlpha = pulse;
    ctx.fillRect(x, y, 1, 1);
  }
}

/** Lebendiges Titelbild. Es entsteht in kleinen Schritten nach dem ersten Bildaufbau und blendet dann ein. */
export function TitleScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  const part = dayPart();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const buffer = createCanvas(TITLE_W, TITLE_H), art = context(buffer, { alpha: false }), ctx = context(canvas, { alpha: false });
    let frame = 0, last = 0, resting = false;
    const show = (now: number): void => {
      if (!ready) return;
      draw(art, ready, now / 1000);
      ctx.drawImage(buffer, 0, 0);
      canvas.dataset.ready = 'true';
    };
    const loop = (now: number): void => {
      // „Weniger Bewegung“ kann jederzeit ein- oder ausgeschaltet werden: Dann steht ein festes Bild.
      if (calm()) {
        if (!resting) show(40_000);
        resting = true;
      } else if (now - last >= FRAME_MS) {
        resting = false;
        last = now;
        show(now);
      }
      frame = requestAnimationFrame(loop);
    };
    const run = (): void => { frame = requestAnimationFrame(loop); };
    if (ready?.part === part) run();
    else {
      const steps = paintTitle(part);
      const build = (): void => {
        const start = performance.now();
        for (;;) {
          const step = steps.next();
          if (step.done) {
            ready = toStage(step.value);
            run();
            return;
          }
          if (performance.now() - start > 10) break;
        }
        frame = requestAnimationFrame(build);
      };
      frame = requestAnimationFrame(build);
    }
    return () => cancelAnimationFrame(frame);
  }, [part]);

  return (
    <div className={styles.scene} data-part={part} aria-hidden>
      <canvas ref={ref} className={styles.canvas} width={TITLE_W} height={TITLE_H} />
    </div>
  );
}
