import { useCallback, useEffect, useRef, useState } from 'react';
import { DAY_LENGTH } from '../../gfx/scene/daylight';
import { KingdomScene } from '../../gfx/scene/KingdomScene';
import { constructionQueue, helpBuild } from '../../game/systems/buildings';
import { derived } from '../../game/engine/derived';
import { act, game, movePlacement, onSignal, openSheet, settings, useUi } from '../../store';
import { GatherDock } from '../kingdom/GatherDock';
import { PlacementPanel, type Site } from '../kingdom/PlacementPanel';
import { QuestBand } from '../kingdom/QuestBand';
import { RealmButtons } from '../kingdom/RealmButtons';
import { gatherAt, stage } from '../kingdom/stage';
import { WorkList } from '../kingdom/WorkList';
import css from '../kingdom/kingdom.module.css';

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
  const [site, setSite] = useState<Site | null>(null);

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
      },
      onPlacementChange: (p) => {
        setSite({ ok: p.ok, error: p.error, bonus: p.bonus });
        movePlacement(p.x, p.y);
      },
      reducedMotion: () => settings.get().reducedMotion,
      dayNight: () => settings.get().dayNight,
      showGrid: () => settings.get().showGrid,
    });
    stage.scene = scene;
    const setTime = () => {
      const state = game.peek();
      if (state) scene.setTimeOfDay(settings.get().dayNight ? (state.time / DAY_LENGTH) % 1 : null);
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
  }, [active, params]);

  const show = useCallback((uid: number) => {
    setPinned((old) => (old === uid ? null : uid));
    stage.scene?.focusBuilding(uid);
  }, []);

  return (
    <div className={css.screen} data-active={active} aria-hidden={!active} data-testid="kingdom">
      <canvas ref={canvas} className={css.canvas} aria-label="Dein Königreich. Gebäude, Bäume und Felsen lassen sich antippen." />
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
