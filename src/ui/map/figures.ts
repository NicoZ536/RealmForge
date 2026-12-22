/** Pixelfiguren der Truppen für Musterplatz, Einsatzplanung und Schlachtbild. Reine Berechnung ohne DOM. */
import type { TroopId } from '../../game/types';
import { Pix, blend, scaleColor } from '../../gfx/pixel';
import { figure, type Figure } from '../../gfx/illustrations/kit';

export type Team = 'us' | 'foe';
export type Pose = 'stand' | 'step' | 'strike' | 'down';
export const FIGURE_W = 62;
export const FIGURE_H = 44;
/** Fußpunkt der Figur auf ihrer Fläche. */
export const FOOT_X = 26;
export const FOOT_Y = 41;

const WOOD = 0x8a5a34, STEEL = 0xc6d2e2, GOLD = 0xf2c14a;

interface Colors { cloth: number; cape: number; hat: number; shield: number; trim: number }
const US: Record<TroopId, Colors> = {
  militia: { cloth: 0xa98550, cape: 0x3f66b5, hat: 0xb0662f, shield: 0xb5773c, trim: 0x3f74b5 },
  spearman: { cloth: 0x3f6cb8, cape: 0x2d4f90, hat: STEEL, shield: 0x3f74b5, trim: GOLD },
  archer: { cloth: 0x4f9150, cape: 0x35703c, hat: 0x3f8048, shield: 0, trim: GOLD },
  knight: { cloth: 0xaebccf, cape: 0x3a62b0, hat: STEEL, shield: 0x3f74b5, trim: GOLD },
  battlemage: { cloth: 0x7a55b0, cape: 0x4f3a86, hat: 0x5d3f96, shield: 0, trim: 0x7fe3ff },
};
const FOE: Record<TroopId, Colors> = {
  militia: { cloth: 0x6e4a44, cape: 0x6f2a28, hat: 0x5a4038, shield: 0x6b4630, trim: 0xb03a34 },
  spearman: { cloth: 0xa83a34, cape: 0x74241f, hat: 0x8a8794, shield: 0x9a2f2c, trim: 0x2a2030 },
  archer: { cloth: 0x7d4a34, cape: 0x5a2a28, hat: 0x6a3630, shield: 0, trim: 0xd8a040 },
  knight: { cloth: 0x4c4858, cape: 0x8f2a2a, hat: 0x5c586a, shield: 0x8f2a2a, trim: 0xd8a040 },
  battlemage: { cloth: 0x3c2f4e, cape: 0x74241f, hat: 0x2e2440, shield: 0, trim: 0xff7a4a },
};

/** Pferd in Seitenansicht, Blick nach rechts. */
function horse(p: Pix, x: number, y: number, tone: number, drape: number, trim: number, pose: Pose): void {
  const back = scaleColor(tone, 0.7), run = pose === 'step' ? 2.4 : pose === 'strike' ? -1.6 : 0;
  p.fill(0x1a1030, (m) => m.ellipse(x, y, 13, 1.8), { alpha: 0.34 });
  p.part(back, (m) => m.line(x - 5, y - 9, x - 5 - run, y - 1, 2.4, 1.8).line(x + 6, y - 9, x + 6 + run, y - 1, 2.4, 1.8), { round: 1 });
  p.part(tone, (m) => m.line(x - 8, y - 9, x - 9 + run, y - 1, 2.6, 1.8).line(x + 9, y - 9, x + 9 - run, y - 1, 2.6, 1.8), { round: 1 });
  p.part(back, (m) => m.line(x - 9.6, y - 14, x - 12.6, y - 7, 2.6, 1.6), { round: 1 });
  p.part(tone, (m) => m.ellipse(x, y - 12, 10.4, 5).line(x + 7.4, y - 14, x + 13.4, y - 23, 7, 5).ellipse(x + 17, y - 22.4, 4.6, 3).poly([x + 12.4, y - 25], [x + 13.4, y - 29.4], [x + 15.4, y - 25]), { round: 3.4 });
  p.part(back, (m) => m.line(x + 5.6, y - 17, x + 11.4, y - 26, 2.8, 1.8), { round: 1, edge: false });
  p.part(drape, (m) => m.poly([x - 9.6, y - 15], [x + 7, y - 15.6], [x + 8, y - 6], [x + 4, y - 7.4], [x, y - 6], [x - 4, y - 7.4], [x - 9.6, y - 6]), { round: 2 });
  p.fill(trim, (m) => { for (let i = -9; i < 8; i += 1) m.rect(x + i, y - 8 + (Math.abs((i + 9) % 8 - 4) > 2 ? 1 : 0), 1, 1); }, { clip: true });
  p.dots(0x201428, x + 16, y - 24, x + 20, y - 22);
}

const shieldOf = (tone: number, trim: number, round: boolean) => (q: Pix, x: number, y: number, s: number): void => {
  if (round) q.part(tone, (m) => m.ellipse(x, y, 3.6 * s), { round: 2.2 });
  else q.part(tone, (m) => m.poly([x - 3 * s, y - 4 * s], [x + 3 * s, y - 4 * s], [x + 3 * s, y + 1 * s], [x, y + 5 * s], [x - 3 * s, y + 1 * s]), { round: 1.8 });
  q.part(trim, (m) => m.ellipse(x, y - (round ? 0 : 0.6), 1.2 * s), { round: 1, edge: false });
};

function paint(p: Pix, id: TroopId, team: Team, pose: Pose): void {
  const c = (team === 'us' ? US : FOE)[id], x = FOOT_X, y = FOOT_Y, strike = pose === 'strike', s = 1.55;
  const base: Figure = { s, cloth: c.cloth, legs: team === 'us' ? 0x5a4a52 : 0x3a2e38, walk: pose === 'step' || strike, face: 1, mood: 'grim', skin: team === 'us' ? 0xf0bb8a : 0xd9a07a };
  switch (id) {
    case 'militia':
      figure(p, x, y, { ...base, hat: 'cap', hatTone: c.hat, hair: 0x6b4226, belt: 0x5a3a24, left: [-0.6, 3], itemBack: shieldOf(c.shield, c.trim, true), right: strike ? [4.6, 0.4] : [2.4, 2.6],
        item: (q, hx, hy, k) => { // Mistgabel
          const dx = strike ? 9 * k : 2 * k, dy = strike ? -2.4 * k : -10.5 * k;
          q.part(WOOD, (m) => m.line(hx - dx * 0.55, hy - dy * 0.55, hx + dx, hy + dy, 1.7), { round: 1 });
          const ux = strike ? 0 : 1, uy = strike ? 1 : 0, tx = hx + dx, ty = hy + dy;
          q.part(STEEL, (m) => { for (const o of [-2, 0, 2]) m.line(tx + ux * o * k, ty + uy * o * k, tx + ux * o * k + (strike ? 3.6 * k : 0.4), ty + uy * o * k - (strike ? 0.4 : 3.6 * k), 1.1); m.line(tx - ux * 2 * k, ty - uy * 2 * k, tx + ux * 2 * k, ty + uy * 2 * k, 1.2); }, { round: 0.8 });
        } });
      break;
    case 'spearman':
      figure(p, x, y, { ...base, hat: 'helm', hatTone: c.hat, cape: c.cape, belt: 0x4a3428, left: [0, 3], right: strike ? [4.4, 1.6] : [2.2, 2.4],
        item: (q, hx, hy, k) => {
          const dx = strike ? 11 * k : 1.4 * k, dy = strike ? -1.6 * k : -12.6 * k;
          q.part(WOOD, (m) => m.line(hx - dx * 0.62, hy - dy * 0.62, hx + dx, hy + dy, 1.6), { round: 1 });
          const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, tx = hx + dx, ty = hy + dy;
          q.part(STEEL, (m) => m.poly([tx + ux * 5, ty + uy * 5], [tx - uy * 2, ty + ux * 2], [tx - ux * 1.4, ty - uy * 1.4], [tx + uy * 2, ty - ux * 2]), { round: 1.2 });
        }, itemBack: shieldOf(c.shield, c.trim, false) });
      break;
    case 'archer':
      figure(p, x, y, { ...base, hat: 'hood', hatTone: c.hat, cape: c.cape, belt: 0x5a3a24, left: strike ? [0.4, 0.6] : [-1, 4], right: [4.2, 1.4],
        item: (q, hx, hy, k) => {
          q.part(0xa8683a, (m) => m.arc(hx - 4.4 * k, hy, 6 * k, 1.7, 290, 430), { round: 1 });
          const top = [hx - 2.3 * k, hy - 5.6 * k] as const, low = [hx - 2.3 * k, hy + 5.6 * k] as const, pull = strike ? hx - 6 * k : hx - 2.3 * k;
          q.fill(0xf4ead0, (m) => m.line(top[0], top[1], pull, hy, 0.9).line(pull, hy, low[0], low[1], 0.9));
          if (strike) { q.fill(0xe8d0a0, (m) => m.line(pull, hy, hx + 3 * k, hy, 1)); q.fill(STEEL, (m) => m.rect(hx + 3 * k, hy - 1, 2, 2)); }
        } });
      break;
    case 'knight':
      horse(p, x - 2, y, team === 'us' ? 0xe9e2d6 : 0x4a3c40, c.cape, c.trim, pose);
      figure(p, x - 4, y - 9, { ...base, s: 1.35, sit: true, walk: false, hat: 'helm', hatTone: c.hat, cape: c.cape, left: [0, 3], right: [2.8, 2.6],
        item: (q, hx, hy, k) => {
          const dx = strike ? 19 * k : 2.4 * k, dy = strike ? 1.2 * k : -13 * k;
          q.part(team === 'us' ? 0xd8c8a8 : 0x6b4a3a, (m) => m.line(hx - dx * 0.4, hy - dy * 0.4, hx + dx, hy + dy, 2, 1.4), { round: 1 });
          q.part(c.trim, (m) => m.poly([hx + dx * 0.76, hy + dy * 0.78], [hx + dx * 0.76 - 5, hy + dy * 0.78 + 1.6], [hx + dx * 0.7, hy + dy * 0.7 + 3.4]), { round: 1 });
        }, itemBack: shieldOf(c.shield, c.trim, false) });
      break;
    case 'battlemage':
      figure(p, x, y, { ...base, walk: false, robe: true, hat: 'wizard', hatTone: c.hat, belt: c.trim, beard: team === 'us' ? 0xe8e4ee : undefined, left: strike ? [-2.6, -1.6] : [-1.2, 4.4], right: strike ? [4, 0.4] : [2.6, 2.4],
        item: (q, hx, hy, k) => {
          q.part(WOOD, (m) => m.line(hx - (strike ? 1.4 : 0.2) * k, hy + 7 * k, hx + (strike ? 1.6 : 0.2) * k, hy - 8 * k, 1.7), { round: 1 });
          const ox = hx + (strike ? 1.8 : 0.2) * k, oy = hy - 9.6 * k;
          q.part(c.trim, (m) => m.ellipse(ox, oy, (strike ? 2.8 : 2.1) * k), { round: 2 });
          q.fill(0xffffff, (m) => m.rect(ox - 1, oy - 1.4, 1.6, 1.6));
        } } as Figure);
      break;
  }
}

const cache = new Map<string, Pix>();
export function trooper(id: TroopId, team: Team, pose: Pose): Pix {
  const key = `${id}/${team}/${pose}`;
  let hit = cache.get(key);
  if (hit) return hit;
  hit = new Pix(FIGURE_W, FIGURE_H);
  if (pose !== 'down') paint(hit, id, team, pose);
  else {
    // Zu Boden gegangen: Standbild um 90° gelegt
    const up = trooper(id, team, 'stand'), lift = id === 'knight' ? 6 : 3;
    for (let y = 0; y < FIGURE_H; y++) for (let x = 0; x < FIGURE_W; x++) if (up.alpha(x, y) > 200) hit.set(FOOT_X + 16 - (FOOT_Y - y), FOOT_Y - lift + (x - FOOT_X) * 0.62, blend(up.color(x, y), 0x3a3040, 0.22));
  }
  cache.set(key, hit);
  return hit;
}
