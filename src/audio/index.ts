/**
 * Ton von Realmforge – vollständig zur Laufzeit erzeugt, ohne Dateien.
 *
 *   audio.install()            einmal beim Start: Freigabe bei Berührung, Ruhe im Hintergrund
 *   audio.unlock()             aus einem Tippen heraus; install() erledigt das selbst
 *   audio.play('build_done')   Klang auslösen (Namen: SfxName)
 *   audio.setScene({...})      Musik und Umgebung; darf beliebig oft aufgerufen werden
 *   audio.applySettings(s)     Lautstärken und Vibration
 *   audio.haptic('tap')        kurze Vibration, sofern das Gerät es kann (iPhone-Safari: nein, siehe hapticsSupported)
 *
 * Ohne WebAudio (Tests, sehr alte Browser) sind alle Aufrufe wirkungslos.
 */
import { Ambience } from './ambience';
import { styleOfAge } from './composer';
import { buildGraph, type Graph } from './graph';
import { Band } from './instruments';
import { MusicPlayer } from './player';
import { playSfx, type SfxName } from './sfx';

export { SFX_NAMES, type SfxName } from './sfx';

export interface AudioScene {
  mode: 'menu' | 'game';
  /** 0..6 */
  age: number;
  /** 0 = Tag … 1 = tiefe Nacht. */
  night: number;
  population: number;
}
export type Haptic = 'tap' | 'success' | 'heavy';
type Volumes = { music: number; sfx: number; ambience: number; haptics: boolean };

const PUMP_MS = 250;
/** Derselbe Klang höchstens so oft (s); schützt bei Dauerfeuer. */
const REPEAT_GAP = 0.045;
/** Lautstärkeempfinden ist nicht linear: Regler quadratisch umsetzen. */
const curve = (v: number) => v * v;
const VIBRATION: Record<Haptic, number | number[]> = { tap: 8, success: [12, 40, 18], heavy: [30, 50, 45] };

let graph: Graph | null = null;
let context: AudioContext | null = null;
let music: MusicPlayer | null = null;
let ambience: Ambience | null = null;
let pump: ReturnType<typeof setInterval> | null = null;
let scene: AudioScene = { mode: 'menu', age: 0, night: 0, population: 0 };
let volumes: Volumes = { music: 0.6, sfx: 0.8, ambience: 0.6, haptics: true };
let installed = false;
const lastPlayed = new Map<SfxName, number>();

const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

function start(): AudioContext | null {
  if (context) return context;
  if (typeof AudioContext === 'undefined') return null;
  try {
    // „ambient“: achtet auf den Stummschalter und lässt fremde Musik weiterlaufen (Safari ab 16.4).
    const media = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (media) media.type = 'ambient';
    context = new AudioContext({ latencyHint: 'interactive' });
    // Eine Freigabe kann erst gelingen, wenn die App schon wieder verborgen ist; auch dann herrscht Ruhe.
    context.addEventListener('statechange', () => { if (hidden()) sleep(); });
    graph = buildGraph(context);
    applyVolumes(0);
  } catch (error) {
    console.warn('[Ton] nicht verfügbar', error);
    context = null;
    graph = null;
  }
  return context;
}

function applyVolumes(glide = 0.05): void {
  if (!graph) return;
  const t = graph.ctx.currentTime;
  const set = (node: GainNode, value: number) => (glide > 0 ? node.gain.setTargetAtTime(value, t, glide) : node.gain.setValueAtTime(value, t));
  set(graph.sfx, curve(volumes.sfx) * 1.1);
  set(graph.music, curve(volumes.music) * 2.8);
  set(graph.ambience, curve(volumes.ambience) * 1.5);
}

/** Musik und Umgebung laufen nur, solange sie hörbar sind. */
function work(): void {
  if (!graph || !context || context.state !== 'running' || hidden()) return;
  const now = context.currentTime;
  if (volumes.music > 0) {
    music ??= new MusicPlayer(new Band(graph));
    music.setStyle(scene.mode === 'menu' ? 'menu' : styleOfAge(scene.age), scene.mode === 'game' && scene.night > 0.6, now);
    music.pump(now);
  } else {
    music?.stop(0.3);
    music = null;
  }
  if (volumes.ambience > 0) {
    ambience ??= new Ambience(graph);
    ambience.set({ night: scene.night, population: scene.population, menu: scene.mode === 'menu' }, now);
    ambience.pump(now);
  }
}

function unlock(): void {
  const ctx = start();
  if (!ctx || hidden()) return;
  // iOS meldet nach Anrufen „interrupted“; jede Berührung versucht es erneut.
  if (ctx.state !== 'running') ctx.resume().then(work, () => undefined);
  pump ??= setInterval(work, PUMP_MS);
}

const wake = (): void => { if (!context || context.state !== 'running' || !pump) unlock(); };

function sleep(): void {
  if (pump) clearInterval(pump);
  pump = null;
  if (context?.state === 'running') void context.suspend().catch(() => undefined);
}

export const audio = {
  unlock,

  install(): void {
    if (installed || typeof window === 'undefined') return;
    installed = true;
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (hidden()) sleep();
      else if (context) unlock();
    });
    window.addEventListener('pagehide', sleep);
  },

  play(name: SfxName): void {
    if (!graph || !context || context.state !== 'running' || volumes.sfx <= 0) return;
    const now = context.currentTime;
    if (now - (lastPlayed.get(name) ?? -1) < REPEAT_GAP) return;
    lastPlayed.set(name, now);
    playSfx(graph, name, now + 0.005, 0.97 + Math.random() * 0.06);
  },

  setScene(next: AudioScene): void {
    const mode = next.mode !== scene.mode;
    scene = { ...next, night: Math.min(1, Math.max(0, next.night)) };
    if (mode) work();
  },

  applySettings(settings: Volumes): void {
    volumes = { music: settings.music, sfx: settings.sfx, ambience: settings.ambience, haptics: settings.haptics };
    applyVolumes();
  },

  /** Falsch auf iPhones: Dort sollte der Vibrationsschalter gar nicht erscheinen. */
  hapticsSupported: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',

  haptic(kind: Haptic): void {
    if (volumes.haptics && audio.hapticsSupported) navigator.vibrate(VIBRATION[kind]);
  },
};
