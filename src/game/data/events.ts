import type { EventDef } from '../types';
export const EVENTS: readonly EventDef[] = [];
export const EVENT_MAP: Record<string, EventDef | undefined> = Object.fromEntries(EVENTS.map((t) => [t.id, t]));
