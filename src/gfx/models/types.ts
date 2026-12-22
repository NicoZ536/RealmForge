import type { BuildingTypeId } from '../../game/types';
import type { Voxels } from '../voxel';

/** Ausbaustufe für die Optik: 0 = schlicht … 3 = prächtig. */
export type Tier = 0 | 1 | 2 | 3;

export interface ModelContext {
  tier: Tier;
  /** Animationsbild 0..frames-1 (nur wenn `frames` gesetzt ist). */
  frame: number;
  /** Spielart 0..2 für Farb- und Detailunterschiede gleicher Häuser. */
  variant?: number;
}

export type Anchor = [x: number, y: number, z: number];

export interface BuildingModel {
  /** Liefert ein Modell der Grundfläche size[0]*16 × size[1]*16 Voxel. Muss deterministisch sein. */
  build(ctx: ModelContext): Voxels;
  /** Anzahl der Animationsbilder im aktiven Betrieb (Windmühle, Wasserrad, Banner …). */
  frames?: number;
  fps?: number;
  /** Austrittspunkte für Partikel in Voxelkoordinaten (Rotation 0). */
  smoke?(tier: Tier): Anchor[];
  sparks?(tier: Tier): Anchor[];
  sparkle?(tier: Tier): Anchor[];
}

export type ModelRegistry = Partial<Record<BuildingTypeId, BuildingModel>>;

export interface PropModel {
  /** Anzahl unterschiedlicher Varianten. */
  variants: number;
  build(variant: number): Voxels;
}
