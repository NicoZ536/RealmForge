import type { WonderId } from '../../game/types';
import type { Voxels } from '../voxel';
/** Weltwunder auf 4×4 Kacheln je fertiggestellter Etappe (0 = Bauplatz … 5 = vollendet). */
export const WONDER_MODELS: Partial<Record<WonderId, (stage: number) => Voxels>> = {};
