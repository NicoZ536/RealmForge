import { useCallback, useEffect, useRef, useState } from 'react';
import { DAY_LENGTH } from '../../gfx/scene/daylight';
import { KingdomScene } from '../../gfx/scene/KingdomScene';
import { constructionQueue, helpBuild } from '../../game/systems/buildings';
import { derived } from '../../game/engine/derived';
import type { GameState } from '../../game/types';
import { act, game, movePlacement, onSignal, openSheet, settings, useDialog, useUi } from '../../store';
import { calm } from '../kit';
import { GatherDock } from '../kingdom/GatherDock';
import { PlacementPanel, type Site } from '../kingdom/PlacementPanel';
import { createMoodWatch } from '../kingdom/mood';
import { QuestBand } from '../kingdom/QuestBand';
import { RealmButtons } from '../kingdom/RealmButtons';
import { gatherAt, stage } from '../kingdom/stage';
import { WorkList } from '../kingdom/WorkList';
import css from '../kingdom/kingdom.module.css';

const inProgress = (state: GameState, uid: number): boolean => constructionQueue(state).some((b) => b.uid === uid);

/** Lebendiges Dorf mit sparsamer Bedienung darüber. Bleibt dauerhaft eingehängt; bei `active = false` pausiert die Szene. */
export function KingdomScreen({ active }: { active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const placement = useUi((s) => s.placement);
  const params = useUi((s) => s.params);
  const openUid = useUi((s) => { const sheet = s.sheets[s.sheets.length - 1]; return sheet?.name === 'building' ? sheet.params.uid : null; });
  /** In der Bauliste aufgeklappte Baustelle. */
  const [pinned, setPinned] = useState<number | null>(null);
  /** Über „Auf der Karte zeigen“ markierte Baustelle. */
  const focused = useRef<number | null>(null);
  const [site, setSite] = useState<Site | null>(null);
  /** Das erste Bild entsteht verteilt über mehrere Takte; so lange deckt ein Schleier die leere Fläche. */
  const [ready, setReady] = useState(false);
  const dialog = useDialog();
  const covered = useUi((s) => s.sheets.length > 0) || dialog !== null;

  useEffect(() => {
    if (!canvas.current) return undefined;
    const scene = new KingdomScene(canvas.current, {
      getState: game.getState,
      onTapBuilding: (uid) => openSheet('building', { uid }),
      onTapConstruction: (uid) => {
        const state = game.getState();
        const b = derived(state).byUid.get(uid);
        if (!b) return;
        if (constructionQueue(state).indexOf(b) >= derived(state).builderSlots) return openSheet('building', { uid });
        setPinned(uid);
        if (act((s) => helpBuild(s, uid), { save: false, sound: 'gather_wood' }).ok) {
          const at = scene.screenOf(uid);
          if (at) scene.spawnFloat('−1 s', at, 'info');
        }
      },
      onGather: (id, x, y) => { gatherAt(id, { x, y }, false); },
      onTapEmpty: (tile) => {
        stage.ground = { ...tile, at: performance.now() };
        setPinned(null);
        // Auch die Markierung aus „Auf der Karte zeigen“, die nicht an der Bauliste hängt.
        focused.current = null;
        scene.setSelected(null);
      },
      onPlacementChange: (p) => {
        setSite({ ok: p.ok, error: p.error, bonus: p.bonus });
        movePlacement(p.x, p.y);
      },
      onTapWonder: (wonder) => openSheet('wonders', { wonder }),
      onReady: () => setReady(true),
      reducedMotion: calm,
      dayNight: () => settings.get().dayNight,
      showGrid: () => settings.get().showGrid,
    });
    stage.scene = scene;
    const moodOf = createMoodWatch();
    const setTime = () => {
      const state = game.peek();
      if (!state) return;
      scene.setTimeOfDay(settings.get().dayNight ? (state.time / DAY_LENGTH) % 1 : null);
      scene.setMood(moodOf(state));
      // Fertig, abgebrochen oder abgerissen: Die Markierung der Baustelle hat ihren Zweck erfüllt.
      setPinned((uid) => (uid !== null && !inProgress(state, uid) ? null : uid));
      if (focused.current !== null && !inProgress(state, focused.current)) {
        focused.current = null;
        scene.setSelected(null);
      }
    };
    setTime();
    const offGame = game.subscribe(setTime);
    const offSettings = settings.subscribe(setTime);
    const offSignal = onSignal((signal) => {
      const el = canvas.current;
      if (!el || (signal.type !== 'ageUp' && signal.type !== 'levelUp' && signal.type !== 'rush')) return;
      const w = el.clientWidth, h = el.clientHeight;
      if (signal.type === 'rush') scene.burst('confetti', { x: w / 2, y: h - 150 });
      else for (const x of [0.25, 0.5, 0.75]) scene.burst('confetti', { x: w * x, y: h * 0.4 });
    });
    return () => {
      offGame();
      offSettings();
      offSignal();
      stage.scene = null;
      scene.destroy();
    };
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    const { scene } = stage;
    scene?.start();
    return () => scene?.stop();
  }, [active]);

  useEffect(() => { stage.scene?.setQuiet(covered); }, [covered]);

  // Von Leisten verdeckte Ränder zählen beim Zentrieren nicht mit.
  useEffect(() => {
    const measure = () => stage.scene?.setInsets({ top: (top.current?.offsetHeight ?? 0) + 8, bottom: bottom.current?.offsetHeight ?? 0 });
    const observer = new ResizeObserver(measure);
    if (top.current) observer.observe(top.current);
    if (bottom.current) observer.observe(bottom.current);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => { stage.scene?.setSelected(openUid ?? pinned); }, [openUid, pinned]);

  // Bauplatzwahl: Die Laufzeit hält die Wahl, die Szene zeichnet sie und meldet Ziehen und Antippen zurück.
  useEffect(() => {
    const { scene } = stage;
    if (!scene) return;
    if (!placement) {
      scene.endPlacement();
      return;
    }
    const shown = scene.getPlacement();
    const uid = placement.mode === 'move' ? placement.uid : null;
    if (!shown || shown.type !== placement.type || shown.uid !== uid) {
      scene.beginPlacement({ type: placement.type, rot: placement.rot, x: placement.x, y: placement.y, ...(uid === null ? {} : { uid }) });
    } else if (shown.rot !== placement.rot) {
      // Die Szene dreht um die Mitte und meldet die neue Ecke selbst.
      scene.updatePlacement({ rot: placement.rot });
    } else if (shown.x !== placement.x || shown.y !== placement.y) {
      scene.updatePlacement({ x: placement.x, y: placement.y });
    }
  }, [placement]);

  // „Auf der Karte zeigen“: openScreen('kingdom', undefined, { focus: uid })
  useEffect(() => {
    if (!active || typeof params.focus !== 'number') return;
    stage.scene?.focusBuilding(params.focus, 3);
    stage.scene?.setSelected(params.focus);
    focused.current = inProgress(game.getState(), params.focus) ? params.focus : null;
  }, [active, params]);

  const show = useCallback((uid: number) => {
    setPinned((old) => (old === uid ? null : uid));
    stage.scene?.focusBuilding(uid);
  }, []);

  return (
    <div className={css.screen} data-active={active} data-ready={ready} aria-hidden={!active} data-testid="kingdom">
      <canvas ref={canvas} className={css.canvas} aria-label="Dein Königreich. Gebäude, Bäume und Felsen lassen sich antippen." />
      <div className={css.veil} data-gone={ready} aria-hidden />
      <div ref={top} className={css.top}>{!placement && <QuestBand />}</div>
      {!placement && (
        <div className={css.rails}>
          <WorkList pinned={pinned} onShow={show} />
          <RealmButtons />
        </div>
      )}
      <div ref={bottom} className={css.bottom}>
        {placement ? <PlacementPanel key={placement.mode === 'move' ? placement.uid : placement.type} placement={placement} site={site} /> : <GatherDock />}
      </div>
    </div>
  );
}
