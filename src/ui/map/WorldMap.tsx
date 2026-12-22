import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { KINGDOM_IDS, KINGDOM_MAP } from '../../game/data/kingdoms';
import { HOME_REGION, REGION_IDS, REGION_MAP } from '../../game/data/regions';
import { claimBlocker, currentExploration, exploreBlocker } from '../../game/systems/regions';
import type { GameState, RegionId } from '../../game/types';
import { openSheet } from '../../store';
import { duration } from '../../utils/format';
import { calm, Icon, ProgressBar } from '../kit';
import { armyJourney, bandTone, mapView, regionPhase, scoutJourney, viewKey, type RegionPhase } from './queries';
import * as S from './mapsprites';
import { paint } from './painter';
import { AREAS, isRegion, MAP_RATIO, spotOf, type Area, type Spot } from './worldmap';
import css from './map.module.css';

const openArea = (area: Area): void => {
  if (isRegion(area)) openSheet('region', { region: area });
  else openSheet('kingdom', { kingdom: area });
};

// ───────────────────────────── Zeichenflächen ─────────────────────────────

const canvases = new WeakMap<S.Stamp, HTMLCanvasElement>();
function canvasOf(stamp: S.Stamp): HTMLCanvasElement {
  let hit = canvases.get(stamp);
  if (!hit) {
    hit = document.createElement('canvas');
    hit.width = stamp.pix.width;
    hit.height = stamp.pix.height;
    hit.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(stamp.pix.rgba), hit.width, hit.height), 0, 0);
    canvases.set(stamp, hit);
  }
  return hit;
}
const stampAt = (ctx: CanvasRenderingContext2D, s: S.Stamp, x: number, y: number, flip = false): void => {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(canvasOf(s), -s.ax, -s.ay);
  ctx.restore();
};

/** Gebiet je Kartenpixel nach Kartenbreite; liegt vor, sobald die Karte einmal gemalt ist. */
const owners = new Map<number, Uint8Array>();
/** Zuletzt gemalte Karte: Beim Zurückkehren steht sie ohne Wartezeit wieder da. */
let last: { key: string; image: ImageData } | null = null;

/** Umriss eines Gebiets als Pixelliste; hebt das angetippte Land hervor. */
function outline(width: number, area: number): number[] {
  const owner = owners.get(width), out: number[] = [];
  if (!owner) return out;
  const height = owner.length / width;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    if (owner[i] === area && (owner[i - 1] !== area || owner[i + 1] !== area || owner[i - width] !== area || owner[i + width] !== area)) out.push(x, y);
  }
  return out;
}

interface Living { state: GameState; pressed: Area | null; edge: number[] }

/** Bewegtes auf der Karte: Marschkolonnen, Schiff, Wolken, Rauch. Ein Aufruf malt ein vollständiges Bild. */
function animate(ctx: CanvasRenderingContext2D, W: number, H: number, frame: number, { state, pressed, edge }: Living): void {
  ctx.clearRect(0, 0, W, H);
  const at = (s: Spot): Spot => ({ x: (s.x / 100) * W, y: (s.y / 100) * H });
  const coast = state.regions.coast.status === 'claimed' || state.regions.coast.status === 'discovered';
  if (coast || state.kingdoms.veyra.discovered) {
    const t = (frame / 900) % 2, k = t < 1 ? t : 2 - t;
    stampAt(ctx, S.ship(1), W * (0.035 + k * 0.05), H * (0.71 + k * 0.13) + Math.sin(frame / 7), t >= 1);
  }
  const draw = (path: Spot[], progress: number, tone: string, group: (x: number, y: number, flip: boolean, k: number) => void) => {
    const points = path.map(at);
    ctx.fillStyle = tone;
    points.forEach((p, i) => { if ((i + Math.floor(frame / 3)) % 6 < 3 && i / points.length > progress) ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2); });
    const i = Math.min(points.length - 1, Math.floor(progress * (points.length - 1)));
    for (let k = 3; k >= 0; k--) {
      const p = points[Math.max(0, i - k * 5)]!, n = points[Math.min(points.length - 1, Math.max(0, i - k * 5) + 2)]!;
      group(p.x + (i - k * 5 < 0 ? (i - k * 5) * 0.8 : 0), p.y, n.x < p.x - 0.2, k);
    }
  };
  const scouts = scoutJourney(state);
  if (scouts) draw(scouts.path, scouts.progress, '#fff4c8', (x, y, flip, k) => { if (k === 0 || k === 2) stampAt(ctx, S.rider(Math.floor(frame / 2) + k), x, y + 2, flip); });
  const army = armyJourney(state);
  if (army) draw(army.path, army.progress, '#e0453c', (x, y, flip, k) => {
    if (k === 1) stampAt(ctx, S.banner(Math.floor(frame / 3), 0x2f62b8), x, y + 2);
    stampAt(ctx, S.marcher(Math.floor(frame / 2) + k, k % 2 ? 0x3f6cb8 : 0xa98550), x, y + 3, flip);
  });
  // Rauch über der Heimat
  const home = at(spotOf('green_valley'));
  for (let i = 0; i < 4; i++) {
    const t = ((frame / 26 + i / 4) % 1), size = 1 + Math.round(t * 2);
    ctx.fillStyle = `rgba(255,255,255,${(0.6 * (1 - t)).toFixed(2)})`;
    ctx.fillRect(Math.round(home.x + 9 + t * 7 + Math.sin(t * 6 + i)), Math.round(home.y - 2 - t * 15), size, size);
  }
  // Wolkenschatten und Wolken ziehen gemächlich nach Osten
  for (const [i, lane] of [0.17, 0.52, 0.86].entries()) {
    const span = W + 90, x = ((frame * (0.09 + i * 0.03) + i * 97) % span) - 45, y = H * lane;
    for (const [dx, dy, tone] of [[7, 13, 'rgba(28,20,64,0.13)'], [0, 0, 'rgba(255,252,240,0.82)']] as const) {
      ctx.fillStyle = tone;
      for (const [ox, oy, w, h] of [[-15, 0, 30, 4], [-11, -3, 20, 3], [-5, -6, 11, 3], [-19, 2, 36, 2]] as const) ctx.fillRect(Math.round(x + dx + ox + i * 2), Math.round(y + dy + oy), w - i * 3, h);
    }
  }
  if (pressed) {
    ctx.fillStyle = '#fff3b0';
    for (let i = 0; i < edge.length; i += 2) ctx.fillRect(edge[i]!, edge[i + 1]!, 1, 1);
  }
}

// ───────────────────────────── Karte ─────────────────────────────

export function WorldMap({ state }: { state: GameState }) {
  const box = useRef<HTMLDivElement>(null), base = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null);
  const [W, setW] = useState(0);
  const [painted, setPainted] = useState(false);
  const [pressed, setPressed] = useState<Area | null>(null);
  const H = Math.round(W * MAP_RATIO);
  const view = mapView(state), key = viewKey(view);
  const live = useRef<Living & { view: typeof view }>({ state, pressed, edge: [], view });
  useEffect(() => { live.current = { ...live.current, state, view }; });

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return undefined;
    const measure = () => setW(Math.max(150, Math.ceil(node.clientWidth / 2)));
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (W === 0) return undefined;
    const show = (image: ImageData) => {
      base.current?.getContext('2d')?.putImageData(image, 0, 0);
      setPainted(true);
    };
    const stamp = `${W}/${key}`;
    if (last?.key === stamp) { show(last.image); return undefined; }
    let current = true;
    void paint({ kind: 'map', width: W, view: live.current.view }).then(({ rgba, width, height, owner }) => {
      if (owner) owners.set(width, owner);
      if (!current || typeof ImageData === 'undefined') return;
      last = { key: stamp, image: new ImageData(rgba, width, height) };
      show(last.image);
    });
    return () => { current = false; };
  }, [W, key]);

  useEffect(() => {
    if (W === 0) return undefined;
    live.current = { ...live.current, pressed, edge: pressed ? outline(W, AREAS.indexOf(pressed)) : [] };
    const ctx = top.current?.getContext('2d');
    if (!ctx) return undefined;
    let frame = Math.floor(performance.now() / 125);
    const tick = () => { if (!document.hidden) animate(ctx, W, H, calm() ? 40 : frame++, live.current); };
    tick();
    const timer = setInterval(tick, 125);
    return () => clearInterval(timer);
  }, [W, H, pressed]);

  const areaAt = (e: MouseEvent): Area | null => {
    const r = e.currentTarget.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / 2), y = Math.floor((e.clientY - r.top) / 2);
    const owner = owners.get(W);
    if (!owner) return null;
    const hit = (dx: number, dy: number): Area | undefined => (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H ? undefined : AREAS[owner[(y + dy) * W + x + dx]!]);
    // Knapp daneben im Wasser zählt noch zur nächsten Küste
    for (let r = 0; r <= 12; r += 3) for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, -r], [0, r], [r, -r], [-r, -r], [r, r], [-r, r]] as const) { const found = hit(dx, dy); if (found) return found; }
    return null;
  };

  return (
    <div ref={box} className={css.world} style={{ height: H * 2 || undefined }}>
      <div className={css.ground} style={{ width: W * 2, height: H * 2 }} data-painted={painted} data-testid="weltkarte"
        onPointerDown={(e) => setPressed(areaAt(e))} onPointerUp={() => setPressed(null)} onPointerCancel={() => setPressed(null)} onPointerLeave={() => setPressed(null)}
        onClick={(e) => { const area = areaAt(e); if (area) openArea(area); }}>
        <canvas ref={base} width={W} height={H} aria-hidden />
        <canvas ref={top} width={W} height={H} aria-hidden />
      </div>
      {W > 0 && (
        <>
          {REGION_IDS.map((id) => <RegionLabel key={id} id={id} state={state} width={W * 2} />)}
          {KINGDOM_IDS.filter((id) => state.kingdoms[id].discovered).map((id) => {
            const def = KINGDOM_MAP[id], conflict = state.kingdoms[id].conflict !== null;
            return (
              <Label key={id} area={id} width={W * 2} text={def.name} kind="kingdom" dy={18} tone={bandTone(def.crest.bg)} hint={`Nachbarreich${conflict ? ', fordert Tribut' : ''}`}>
                {conflict && <span className={css.labelAlert}><Icon name="ui:warning" size={16} />Forderung</span>}
              </Label>
            );
          })}
        </>
      )}
      <div className={css.worldFrame} aria-hidden />
    </div>
  );
}

function Label({ area, text, width, kind, dy, tone, hint, children }: { area: Area; text: string; width: number; kind: RegionPhase | 'kingdom'; dy: number; tone?: string; hint: string; children?: ReactNode }) {
  const { x, y } = spotOf(area), half = Math.min(140, text.length * 7.4 + 30) / 2 + 4;
  return (
    <button type="button" className={css.label} data-kind={kind} aria-label={`${text}, ${hint}`} onClick={() => openArea(area)}
      style={{ left: Math.max(half, Math.min(width - half - 6, (x / 100) * width)), top: `calc(${y}% + ${dy}px)` }}>
      <span className={css.ribbon} style={tone ? { background: tone } : undefined}>
        <span className={css.labelName}>{!isRegion(area) && <Icon name={`crest:${area}`} size={16} />}{text}</span>
        {children}
      </span>
    </button>
  );
}

const PHASES: Record<RegionPhase, string> = { home: 'deine Heimat', locked: 'unerforscht', open: 'kann erkundet werden', exploring: 'wird erkundet', discovered: 'entdeckt', claimed: 'gehört zu deinem Reich' };

function RegionLabel({ id, state, width }: { id: RegionId; state: GameState; width: number }) {
  const phase = regionPhase(state, id), run = phase === 'exploring' ? currentExploration(state) : null;
  const dy = id === HOME_REGION ? (state.age === 0 ? 20 : 34) : phase === 'claimed' ? 26 : phase === 'discovered' ? 12 : -10;
  return (
    <Label area={id} text={REGION_MAP[id].name} width={width} kind={phase} dy={dy} hint={PHASES[phase]}>
      {phase === 'open' && <span className={css.labelSub}><Icon name="ui:expedition" size={16} />{exploreBlocker(state, id) ? 'Erkundbar' : 'Jetzt erkunden'}</span>}
      {run && <span className={css.labelRun}><ProgressBar thin tone="gold" value={run.progress} /><span>{duration(run.secondsLeft)}</span></span>}
      {phase === 'discovered' && <span className={css.labelSub}><Icon name="ui:outpost" size={16} />{claimBlocker(state, id) ? 'Entdeckt' : 'Erschließbar'}</span>}
    </Label>
  );
}
