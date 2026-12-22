import type { EventDef } from '../types';
import { EARLY_EVENTS } from './events/early';
import { LATE_EVENTS } from './events/late';
import { MIDDLE_EVENTS } from './events/middle';
import { REGIONAL_EVENTS } from './events/regional';

export const EVENTS: readonly EventDef[] = [...EARLY_EVENTS, ...MIDDLE_EVENTS, ...LATE_EVENTS, ...REGIONAL_EVENTS];
export const EVENT_MAP: Record<string, EventDef | undefined> = Object.fromEntries(EVENTS.map((t) => [t.id, t]));
