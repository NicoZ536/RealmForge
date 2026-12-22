/**
 * Bildschirmfotos und Messwerte der Dorfansicht im iPhone-Format (393×852).
 *   npx tsx scripts/scene-shot.ts <ausgabeordner> [szenen] [dpr=2] [seed=7]
 * NO_WORKER=1 prüft den Betrieb ohne Web Worker.
 * Szenen (kommagetrennt): start, village, city, golden, night, dusk, place, wide, close, people, tap, perf – Standard: alle.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out = '.art/scene', which = 'start,village,city,golden,night,dusk,place,wide,close,people,tap,perf', dprArg = '2', seedArg = '7'] = process.argv.slice(2);
const wanted = new Set(which.split(','));
mkdirSync(out, { recursive: true });

/** Läuft im Browser: baut Spielstände und steuert die Szene. */
const HARNESS = `
import { createGame } from '/src/game/engine/state.ts';
import { touch } from '/src/game/engine/derived.ts';
import { slotsOf } from '/src/game/engine/staffing.ts';
import { checkPlacement, findSpot } from '/src/game/systems/buildings.ts';
import { BUILDING_MAP } from '/src/game/data/buildings.ts';
import { terrainAt, inTerritory } from '/src/game/engine/world.ts';
import { KingdomScene } from '/src/gfx/scene/KingdomScene.ts';

const SEED = ${Number(seedArg)};
const LISTS = {
  1: ['hut','hut','woodhouse','well','lumberjack','quarry','farm','fisher','claypit','sawmill','market','chapel','tent','warehouse'],
  2: ['market','chapel','stonehouse','woodhouse','woodhouse','hut','well','tavern','warehouse','sawmill','stonemason','mill','bakery','smithy','lumberjack','farm','livestock','fisher','quarry','watchtower','stonehouse','herbgarden','weaver','barracks'],
  5: ['castle','cathedral','university','market','bank','guild','library','academy','embassy','treasury','villa','manor','burgherhouse','townhouse','townhouse','burgherhouse','stonehouse','villa','tradehouse','tavern','warehouse','warehouse','bakery','mill','smithy','smelter','glassworks','weaver','tannery','sawmill','stonemason','magetower','alchemylab','observatory','barracks','healer','chapel','townhouse','burgherhouse','townhouse','watchtower','watchtower','well','farm','farm','livestock','fisher','mine','quarry','lumberjack','hunter','herbgarden','claypit','wonder','townhouse','burgherhouse','stonehouse','stonehouse','manor'],
};
let uid = 1000;
const make = (s, type, x, y, level, extra = {}) => {
  const def = BUILDING_MAP[type];
  const b = { uid: uid++, type, level, x, y, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: def.recipes ? 'active' : 'idle', buildLeft: 0, buildTotal: 0, buildSeq: uid, paid: null, recipe: def.recipes?.[0] ?? null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0, ...extra };
  b.workers = slotsOf(b);
  s.buildings.push(b);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const [w, d] = b.rot % 2 ? [def.size[1], def.size[0]] : def.size;
    if (i < w && j < d && terrainAt(s, x + i, y + j) === 'forest') s.map.cleared.push((y + j) * 40 + x + i);
  }
  touch(s);
  return b;
};
function build(age, population) {
  const s = createGame({ kingdomName: '', rulerName: '', seed: SEED, now: 0 });
  s.age = age;
  s.population.total = population;
  if (age === 0) return s;
  const cap = [1, 4, 6, 8, 10, 13, 15][age];
  const list = LISTS[age >= 5 ? 5 : age >= 2 ? 2 : 1];
  s.buildings = [];
  make(s, 'townhall', 19, 18, cap);
  const free = (x, y) => checkPlacement(s, 'road', x, y, 0).ok;
  const reach = age >= 5 ? 16 : age >= 2 ? 8 : 5;
  for (const line of [10, 14, 18, 22, 26, 30, 34]) for (let k = 20 - reach; k <= 20 + reach; k++) {
    if (Math.abs(line - 20) > reach) continue;
    if (free(line, k)) make(s, 'road', line, k, 1);
    if (free(k, line - 1)) make(s, 'road', k, line - 1, 1);
  }
  let n = 0;
  for (const type of list) {
    let done = false;
    for (let r = 1; r < 19 && !done; r++) for (let y = 20 - r; y <= 20 + r && !done; y++) for (let x = 20 - r; x <= 20 + r && !done; x++) {
      if (Math.max(Math.abs(x - 20), Math.abs(y - 20)) !== r) continue;
      const rot = BUILDING_MAP[type].size[0] === BUILDING_MAP[type].size[1] ? (n % 2) : 0;
      if (!checkPlacement(s, type, x, y, rot).ok) {
        // Große Bauten dürfen Straßen überbauen.
        if (BUILDING_MAP[type].size[0] < 4 && BUILDING_MAP[type].size[1] < 4) continue;
        const [w, d] = BUILDING_MAP[type].size;
        const roads = s.buildings.filter((b) => b.type === 'road' && b.x >= x && b.x < x + w && b.y >= y && b.y < y + d);
        const keep = s.buildings;
        s.buildings = s.buildings.filter((b) => !roads.includes(b));
        if (!checkPlacement(s, type, x, y, 0).ok) { s.buildings = keep; continue; }
      }
      make(s, type, x, y, Math.max(1, Math.min(BUILDING_MAP[type].maxLevel, cap - (n % 4))), { rot });
      done = true;
    }
    n++;
  }
  const deco = age >= 3 ? ['d_tree','d_flowers','d_lantern','d_bench','d_statue','d_banner','d_lantern','d_flowers'] : ['d_flowers','d_tree','d_lantern'];
  let k = 0;
  for (const b of [...s.buildings]) {
    if (b.type === 'road' || b.type.startsWith('d_')) continue;
    for (const [dx, dy] of [[-1, 0], [0, -1], [2, 0], [0, 2], [2, 2]]) if (k < list.length * 0.9 && (b.uid + dx) % 2 && free(b.x + dx, b.y + dy)) make(s, deco[k++ % deco.length], b.x + dx, b.y + dy, 1);
  }
  const work = s.buildings.filter((b) => BUILDING_MAP[b.type].recipes);
  if (work[1]) work[1].status = 'noInput';
  if (work[3]) { work[3].status = 'noWorkers'; work[3].workers = 0; }
  if (work[4]) work[4].status = 'storageFull';
  if (work[5]) work[5].paused = true;
  const homes = s.buildings.filter((b) => BUILDING_MAP[b.type].category === 'housing');
  if (homes[1]) Object.assign(homes[1], { level: 0, status: 'constructing', buildLeft: 47, buildTotal: 100, buildSeq: 1 });
  if (homes[2]) Object.assign(homes[2], { buildLeft: 190, buildTotal: 300, buildSeq: 2 });
  for (const id of Object.keys(s.resources)) s.resources[id] = 100000;
  touch(s);
  return s;
}
const canvas = document.getElementById('c');
const box = window.box = { state: build(0, 3), events: [], calm: false, grid: false };
const scene = window.scene = new KingdomScene(canvas, {
  getState: () => box.state,
  onTapBuilding: (u) => box.events.push('building:' + box.state.buildings.find((b) => b.uid === u)?.type),
  onTapConstruction: (u) => box.events.push('construction:' + u),
  onGather: (id, x, y) => { box.events.push('gather:' + id); scene.spawnFloat('+3', { x, y }, box.events.length % 5 ? 'gain' : 'crit'); },
  onTapEmpty: (t) => box.events.push('empty:' + t.x + ',' + t.y),
  reducedMotion: () => box.calm, dayNight: () => true, showGrid: () => box.grid,
});
window.show = (age, population) => { box.state = build(age, population); box.state.map = { ...box.state.map }; };
window.build = build;
window.findSpot = findSpot;
scene.setTimeOfDay(0.3);
scene.start();
`;

const server = await createServer({
  configFile: false, root: process.cwd(), logLevel: 'error', cacheDir: join(out, '.vite'),
  server: { port: 0, host: '127.0.0.1', hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  plugins: [{
    name: 'scene-harness',
    resolveId: (id) => (id === '/@scene-harness' ? '\0scene-harness' : null),
    load: (id) => (id === '\0scene-harness' ? HARNESS : null),
    configureServer: (s) => {
      s.middlewares.use('/scene', (_req, res) => {
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%;overflow:hidden;background:#1b1626}canvas{width:100vw;height:100vh;display:block}</style><canvas id="c"></canvas><script type="module" src="/@scene-harness"></script>');
      });
    },
  }],
});
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 0;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: Number(dprArg), hasTouch: true, isMobile: true });
  if (process.env.NO_WORKER) await page.addInitScript('delete window.Worker');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/scene`);
  await page.waitForFunction('window.scene !== undefined');
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>;
  const shot = async (name: string, wait = 1500) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(name, JSON.stringify(await run('scene.stats')));
  };
  if (wanted.has('start')) await shot('start', 2500);
  if (wanted.has('tap')) {
    // Drei Finger tippen gleichzeitig und wiederholt auf denselben Baum; jeder Tipp muss zählen.
    const target = await run<{ x: number; y: number }>(`(() => { const it = scene.items.find((i) => i.prop?.gather === 'wood' && i.prop.key === 'oak' && scene.camera.toScreenX(i.dx) > 60 && scene.camera.toScreenX(i.dx) < 330 && scene.camera.toScreenY(i.dy) > 300 && scene.camera.toScreenY(i.dy) < 700); return { x: scene.camera.toScreenX(it.dx), y: scene.camera.toScreenY(it.dy) - 24 }; })()`);
    const cdp = await page.context().newCDPSession(page);
    const points = [0, 1, 2].map((id) => ({ id, x: target.x + id * 4 - 4, y: target.y + id * 3 }));
    for (let n = 0; n < 5; n++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await shot('tap', 160);
    const events = await run<string[]>('box.events');
    console.log('Tippen: 15 erwartet →', events.length, events.slice(0, 3).join(' '));
    const before = await run<string>('JSON.stringify([scene.camera.x, scene.camera.y, scene.camera.zoom])');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 0, x: 200, y: 400 }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 0, x: 200 + i * 9, y: 400 + i * 6 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(500);
    const panned = await run<string>('JSON.stringify([scene.camera.x, scene.camera.y, scene.camera.zoom])');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 0, x: 150, y: 400 }, { id: 1, x: 250, y: 400 }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 0, x: 150 - i * 6, y: 400 }, { id: 1, x: 250 + i * 6, y: 400 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(500);
    console.log('Gesten:', before, '→ geschoben', panned, '→ gezoomt', await run<string>('JSON.stringify([scene.camera.x, scene.camera.y, scene.camera.zoom])'), 'Ereignisse', (await run<string[]>('box.events')).length);
    await run('scene.focusTile(20, 20, 2, true)');
  }
  if (wanted.has('village')) { await run('show(2, 60)'); await shot('village', 3000); }
  if (wanted.has('people')) { await run('(show(2, 200), scene.focusTile(22, 22, 3.5, true))'); await shot('people', 3500); await run('scene.focusTile(20, 20, 2, true)'); }
  if (['city', 'night', 'dusk', 'place', 'wide', 'close', 'perf'].some((n) => wanted.has(n))) {
    await run('show(5, 400)');
    await page.waitForTimeout(3000);
  }
  if (wanted.has('city')) await shot('city');
  if (wanted.has('close')) { await run('(scene.focusTile(20, 19, 3.5, true), scene.setSelected(box.state.buildings[0].uid))'); await shot('close'); await run('(scene.setSelected(null), scene.focusTile(20, 20, 2, true))'); }
  if (wanted.has('dusk')) { await run('scene.setTimeOfDay(0.735)'); await shot('dusk'); }
  if (wanted.has('night')) { await run('scene.setTimeOfDay(0.88)'); await shot('night'); }
  await run('scene.setTimeOfDay(0.3)');
  if (wanted.has('wide')) { await run('scene.focusTile(20, 20, 1, true)'); await shot('wide', 4000); }
  if (wanted.has('perf')) {
    for (const [label, zoom, time] of [['Zoom 2 Tag', 2, 0.3], ['Zoom 2 Nacht', 2, 0.88], ['Zoom 1 Tag', 1, 0.3], ['Zoom 1 Nacht', 1, 0.88]] as const) {
      await run(`(scene.setTimeOfDay(${time}), scene.focusTile(20, 20, ${zoom}, true))`);
      await page.waitForTimeout(700);
      const ms = await run<number>('(() => { const t = performance.now(); for (let i = 0; i < 60; i++) { scene.camera.pan(Math.sin(i / 5) * 4, Math.cos(i / 5) * 4); scene.render(1 / 60); } scene.ctx.getImageData(0, 0, 1, 1); return (performance.now() - t) / 60; })()');
      console.log(`Messung ${label}: ${ms.toFixed(2)} ms je Bild (${await run('scene.stats.draws')} Objekte)`);
    }
    await run('scene.setTimeOfDay(0.3)');
  }
  if (wanted.has('place')) {
    await run(`(() => { show(2, 60); })()`);
    await page.waitForTimeout(1500);
    await run(`(() => { const spot = findSpot(box.state, 'lumberjack', 15, 13); scene.beginPlacement({ type: 'lumberjack', rot: 0, ...spot }); box.p = scene.getPlacement(); })()`);
    await shot('place');
    console.log('Vorschau', JSON.stringify(await run('box.p')));
    await run(`scene.updatePlacement({ x: 17, y: 16 })`);
    await shot('place-bad', 600);
    console.log('Vorschau', JSON.stringify(await run('scene.getPlacement()')));
    // Vorschau mit dem Finger ziehen, ein Gebäude versetzen, bauen lassen, abreißen.
    await run('(scene.setTimeOfDay(0.3), scene.updatePlacement({ x: 17, y: 10 }), scene.focusTile(18, 11, 2, true))');
    const from = await run<{ x: number; y: number }>('({ x: scene.camera.toScreenX((17.5 - 10.5) * 16), y: scene.camera.toScreenY((17.5 + 10.5 + 1) * 8) })');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 0, ...from }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 0, x: from.x + i * 6.4, y: from.y + i * 3.2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    console.log('Gezogen (2 Kacheln in +x erwartet)', JSON.stringify(await run('scene.getPlacement()')));
    await run(`(() => { scene.endPlacement(); const b = box.state.buildings.find((o) => o.type === 'mill'); scene.beginPlacement({ type: 'mill', rot: 1, x: b.x, y: b.y, uid: b.uid }); })()`);
    await page.waitForTimeout(300);
    console.log('Versetzen', JSON.stringify(await run('scene.getPlacement()')));
    await run(`(() => { scene.endPlacement(); const b = box.state.buildings.find((o) => o.level === 0); b.level = 1; b.buildLeft = 0; box.state.buildings = box.state.buildings.filter((o) => o.type !== 'market'); scene.burst('confetti', b.uid); box.calm = true; box.grid = true; })()`);
    await shot('built', 350);
    await run('(box.calm = false, box.grid = false)');
  }
  if (wanted.has('golden')) { await run('(show(6, 900), scene.focusTile(20, 20, 2, true))'); await shot('golden', 4000); }
  if (errors.length) console.log('FEHLER\n' + [...new Set(errors)].slice(0, 6).join('\n'));
} finally {
  await browser.close();
  await server.close();
}
process.exit(0);
