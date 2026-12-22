/** Bildaufträge der Karte als reine Daten – laufen im Web Worker oder ersatzweise im Hauptthread (ohne DOM). */
import type { KingdomId, RegionId } from '../../game/types';
import { courtScene, paradeScene, regionScene } from './scenes';
import { composeMap, terrain, type MapView } from './worldmap';

export type SceneKey = `region:${RegionId}` | `sketch:${RegionId}` | `court:${KingdomId}` | 'parade';
export type PaintJob = { kind: 'map'; width: number; view: MapView } | { kind: 'scene'; scene: SceneKey };

export interface Painted {
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  /** Nur Karte: Gebiet je Pixel (siehe Terrain.owner), für Treffertest und Umriss. */
  owner: Uint8Array<ArrayBuffer> | null;
}

export function runPaint(job: PaintJob): Painted {
  if (job.kind === 'map') {
    const land = terrain(job.width), { width, height, rgba } = composeMap(land, job.view);
    return { width, height, rgba: new Uint8ClampedArray(rgba), owner: new Uint8Array(land.owner) };
  }
  const [kind, id] = job.scene.split(':') as ['region' | 'sketch' | 'court' | 'parade', string];
  const { width, height, rgba } = kind === 'parade' ? paradeScene() : kind === 'court' ? courtScene(id as KingdomId) : regionScene(id as RegionId, kind === 'region');
  return { width, height, rgba: new Uint8ClampedArray(rgba), owner: null };
}
