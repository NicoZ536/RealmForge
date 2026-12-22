/** Zustand der Oberfläche: Bildschirm, Blätter, Dialogschlange, kurze Meldungen und Bauplatzwahl. */
import { audio, type SfxName } from '../audio';
import type { SlotId } from '../services/storage';
import type { AgeIndex, BuildingTypeId, GatherId, GotoTarget, KingdomId, RegionId, ResourceId, Rotation, WonderId } from '../game/types';
import type { OfflineReport } from './offline';
import { createStore, useStore } from './observable';

export type ScreenId = 'kingdom' | 'economy' | 'population' | 'research' | 'map';

/**
 * Blätter (von unten einfahrend) und ihre Parameter. Oberflächenmodule ergänzen eigene per
 *   declare module '../store/ui' { interface SheetMap { meinBlatt: { id: string } } }
 */
export interface SheetMap {
  build: { category?: string; /** Gesuchter Bau: wird hervorgehoben und ins Bild gerollt. */ type?: BuildingTypeId };
  building: { uid: number };
  gather: { id?: GatherId };
  resource: { res: ResourceId };
  region: { region: RegionId };
  kingdom: { kingdom: KingdomId };
  tech: { tech: string };
  wonders: { wonder?: WonderId };
  age: object;
  quests: { tab?: 'active' | 'daily' | 'weekly' | 'achievements' };
  /** Ohne `tab` öffnet sich, was gerade ansteht: freie Vermächtnispunkte oder die Gründung. */
  prestige: { tab?: 'found' | 'perks' | 'chronicle' };
  happiness: object;
  effects: object;
  log: object;
  settings: object;
  saves: { slot?: SlotId };
}
export type SheetName = keyof SheetMap;
export type SheetEntry = { [K in SheetName]: { id: number; name: K; params: SheetMap[K] } }[SheetName];

export type Tone = 'good' | 'bad' | 'neutral';
export interface Toast {
  id: number;
  text: string;
  tone: Tone;
  icon: string | null;
  /** Antippen führt hierhin. */
  goto: JumpTarget | null;
  /** Wie oft dieselbe Meldung zusammengefasst wurde. */
  count: number;
  /** Antwort auf einen Tipp (Fehler): erscheint auch über einem Dialog, alles andere wartet dahinter. */
  urgent: boolean;
  /** Anzeigedauer in ms. */
  duration: number;
}

export interface ConfirmOptions { title: string; text: string; confirm?: string; cancel?: string; /** Roter Knopf für Unumkehrbares. */ danger?: boolean; icon?: string }

export type DialogEntry = { id: number } & (
  | { kind: 'confirm'; options: ConfirmOptions }
  | { kind: 'offline'; report: OfflineReport }
  | { kind: 'ageUp'; age: AgeIndex }
  /** Mehrere Aufstiege in Folge werden zusammengefasst: von `from` auf `level`. */
  | { kind: 'levelUp'; level: number; from: number }
  /** Kann beim Öffnen bereits erledigt sein: dann mit closeDialog(id) überspringen. */
  | { kind: 'battle'; report: number }
  | { kind: 'event'; uid: number });
type NewDialog = DialogEntry extends infer D ? (D extends DialogEntry ? Omit<D, 'id'> : never) : never;

export type Placement =
  | { mode: 'new'; type: BuildingTypeId; x: number; y: number; rot: Rotation }
  | { mode: 'move'; uid: number; type: BuildingTypeId; x: number; y: number; rot: Rotation };

export interface UiState {
  screen: ScreenId;
  /** Unterreiter je Bildschirm; bleibt beim Wechsel erhalten. */
  tabs: Partial<Record<ScreenId, string>>;
  /** Einmalige Zusatzangaben des letzten Wechsels, z. B. { res: 'wood' }. */
  params: Readonly<Record<string, string | number>>;
  sheets: readonly SheetEntry[];
  dialogs: readonly DialogEntry[];
  toasts: readonly Toast[];
  placement: Placement | null;
}

const initial: UiState = { screen: 'kingdom', tabs: {}, params: {}, sheets: [], dialogs: [], toasts: [], placement: null };
export const ui = createStore<UiState>(initial);
export const useUi = <S>(selector: (state: UiState) => S): S => useStore(ui, selector);

let nextId = 1;

/** Räumt beim Verlassen eines Spiels alles ab; offene Rückfragen gelten als abgelehnt. */
export function resetUi(): void {
  for (const answer of answers.values()) answer(false);
  answers.clear();
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  ui.set(initial);
}

// ───────────────────────────── Bildschirme ─────────────────────────────

/** Wechselt den Bildschirm und schließt offene Blätter. */
export function openScreen(screen: ScreenId, tab?: string, params: UiState['params'] = {}): void {
  const before = ui.get();
  if (before.screen !== screen || (tab && before.tabs[screen] !== tab)) audio.play('tab');
  ui.set({ screen, params, sheets: [], placement: null, tabs: tab ? { ...before.tabs, [screen]: tab } : before.tabs });
}

/** Wechsel von Hand: Das Ziel des letzten Sprungs ist damit erledigt und gilt nicht noch einmal. */
export const setTab = (screen: ScreenId, tab: string): void => {
  if (ui.get().tabs[screen] === tab) return;
  audio.play('tab');
  ui.set((s) => ({ params: {}, tabs: { ...s.tabs, [screen]: tab } }));
};

/** Ziele der Spieldaten und solche, die nur Meldungen der App kennen. */
export type JumpTarget = GotoTarget | 'settings';
type Route = { screen: ScreenId; tab?: string; sheet?: 'build' | 'gather' | 'age' | 'prestige' | 'wonders' | 'quests' | 'settings' };
/** Reiternamen, die die Bildschirme verwenden müssen, damit Hinführungen ankommen. */
export const ROUTES: Readonly<Record<JumpTarget, Route>> = {
  kingdom: { screen: 'kingdom' },
  build: { screen: 'kingdom', sheet: 'build' },
  gather: { screen: 'kingdom', sheet: 'gather' },
  age: { screen: 'kingdom', sheet: 'age' },
  prestige: { screen: 'kingdom', sheet: 'prestige' },
  wonders: { screen: 'kingdom', sheet: 'wonders' },
  quests: { screen: 'kingdom', sheet: 'quests' },
  economy: { screen: 'economy' },
  production: { screen: 'economy', tab: 'production' },
  market: { screen: 'economy', tab: 'market' },
  population: { screen: 'population' },
  workers: { screen: 'population', tab: 'workers' },
  research: { screen: 'research', tab: 'tree' },
  talents: { screen: 'research', tab: 'talents' },
  map: { screen: 'map' },
  regions: { screen: 'map', tab: 'regions' },
  diplomacy: { screen: 'map', tab: 'diplomacy' },
  military: { screen: 'map', tab: 'military' },
  settings: { screen: 'kingdom', sheet: 'settings' },
};

export function goto(target: JumpTarget): void {
  const route = ROUTES[target];
  // Aufgaben, Feste und Ähnliches öffnen sich über dem aktuellen Bildschirm.
  const overlay = target === 'quests' || target === 'prestige' || target === 'age' || target === 'wonders' || target === 'settings';
  if (!overlay) openScreen(route.screen, route.tab);
  if (route.sheet) openSheet(route.sheet, {});
}

// ───────────────────────────── Blätter ─────────────────────────────

/** Legt ein Blatt oben auf den Stapel. Ein bereits offenes gleichen Namens wird ersetzt. */
export function openSheet<K extends SheetName>(name: K, params: SheetMap[K]): void {
  audio.play('open');
  ui.set((s) => ({ sheets: [...s.sheets.filter((e) => e.name !== name), { id: nextId++, name, params } as SheetEntry] }));
}

/** Schließt das oberste oder das angegebene Blatt. */
export function closeSheet(id?: number): void {
  const { sheets } = ui.get();
  if (sheets.length === 0) return;
  audio.play('close');
  ui.set({ sheets: id === undefined ? sheets.slice(0, -1) : sheets.filter((e) => e.id !== id) });
}

export const closeAllSheets = (): void => ui.set({ sheets: [] });

// ───────────────────────────── Dialoge ─────────────────────────────

/** Kleinere Zahl = zuerst. Gleichrangige in Eingangsreihenfolge. */
const RANK: Record<DialogEntry['kind'], number> = { confirm: 0, offline: 1, ageUp: 2, levelUp: 3, battle: 4, event: 5 };
const answers = new Map<number, (yes: boolean) => void>();

export function pushDialog(dialog: NewDialog): number {
  const { dialogs } = ui.get();
  const id = nextId++;
  if (dialog.kind === 'levelUp') {
    const open = dialogs.find((d) => d.kind === 'levelUp');
    if (open?.kind === 'levelUp') {
      ui.set({ dialogs: dialogs.map((d) => (d === open ? { ...open, level: dialog.level } : d)) });
      return open.id;
    }
  }
  if (dialog.kind === 'event' && dialogs.some((d) => d.kind === 'event' && d.uid === dialog.uid)) return id;
  ui.set({ dialogs: [...dialogs, { ...dialog, id } as DialogEntry].sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.id - b.id) });
  return id;
}

/** Legt ein aufgeschobenes Ereignis erneut zur Entscheidung vor. */
export function openEvent(uid: number): void {
  audio.play('open');
  pushDialog({ kind: 'event', uid });
}

/** Schließt einen Dialog; bei Rückfragen ist `answer` die Entscheidung. */
export function closeDialog(id: number, answer = false): void {
  const resolve = answers.get(id);
  answers.delete(id);
  ui.set((s) => ({ dialogs: s.dialogs.filter((d) => d.id !== id) }));
  resolve?.(answer);
}

/** Zeigt eine Rückfrage und liefert die Entscheidung. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  audio.play('open');
  return new Promise((resolve) => { answers.set(pushDialog({ kind: 'confirm', options }), resolve); });
}

/** Der jetzt anzuzeigende Dialog. Während der Bauplatzwahl warten alle außer Rückfragen. */
const visibleDialog = (s: UiState): DialogEntry | null => {
  const first = s.dialogs[0] ?? null;
  return first && s.placement && first.kind !== 'confirm' ? null : first;
};
export const useDialog = (): DialogEntry | null => useUi(visibleDialog);

// ───────────────────────────── Meldungen ─────────────────────────────

const TOAST_LIMIT = 3;
const TOAST_MS = 3600;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export interface ToastOptions { tone?: Tone; icon?: string; goto?: JumpTarget; /** Anzeigedauer in ms. */ duration?: number; sound?: SfxName; /** Siehe Toast.urgent. */ urgent?: boolean }

/** Startet die Uhr einer Meldung neu. Hinter einem Dialog steht sie, sonst liefe die Meldung ungesehen ab. */
function arm(entry: Toast): void {
  clearTimeout(timers.get(entry.id));
  timers.delete(entry.id);
  if (entry.urgent || visibleDialog(ui.get()) === null) timers.set(entry.id, setTimeout(() => dismissToast(entry.id), entry.duration));
}

let held = false;
ui.subscribe(() => {
  const hold = visibleDialog(ui.get()) !== null;
  if (hold === held) return;
  held = hold;
  for (const entry of ui.get().toasts) if (!entry.urgent) arm(entry);
});

/** Zeigt eine kurze Meldung und liefert ihre id; gleiche Texte zählen hoch. */
export function toast(text: string, options: ToastOptions = {}): number {
  if (options.sound) audio.play(options.sound);
  const { toasts } = ui.get();
  const same = toasts.find((t) => t.text === text);
  const duration = options.duration ?? TOAST_MS + text.length * 20;
  if (same) {
    const again = { ...same, count: same.count + 1, urgent: same.urgent || options.urgent === true, duration };
    ui.set({ toasts: toasts.map((t) => (t === same ? again : t)) });
    arm(again);
    return same.id;
  }
  const entry: Toast = { id: nextId++, text, tone: options.tone ?? 'neutral', icon: options.icon ?? null, goto: options.goto ?? null, count: 1, urgent: options.urgent === true, duration };
  const next = [...toasts, entry];
  for (const old of next.slice(0, -TOAST_LIMIT)) {
    clearTimeout(timers.get(old.id));
    timers.delete(old.id);
  }
  ui.set({ toasts: next.slice(-TOAST_LIMIT) });
  arm(entry);
  return entry.id;
}

/** Hängt einer noch sichtbaren Meldung einen Satz an, statt eine zweite daneben zu legen. Falsch, wenn sie schon fort ist. */
export function extendToast(id: number, text: string, goto: JumpTarget): boolean {
  const { toasts } = ui.get();
  const old = toasts.find((t) => t.id === id);
  if (!old) return false;
  const longer: Toast = { ...old, text: `${old.text}. ${text}`, goto, duration: old.duration + text.length * 20 };
  ui.set({ toasts: toasts.map((t) => (t === old ? longer : t)) });
  arm(longer);
  return true;
}

export function dismissToast(id: number): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
  ui.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

// ───────────────────────────── Bauplatzwahl ─────────────────────────────

export function startPlacement(placement: Placement): void {
  audio.play('open');
  ui.set({ placement, screen: 'kingdom', sheets: [] });
}

/** Verschiebt die Vorschau. */
export const movePlacement = (x: number, y: number): void =>
  ui.set((s) => (s.placement && (s.placement.x !== x || s.placement.y !== y) ? { placement: { ...s.placement, x, y } } : {}));

export function rotatePlacement(): void {
  audio.play('tap');
  ui.set((s) => (s.placement ? { placement: { ...s.placement, rot: ((s.placement.rot + 1) % 4) as Rotation } } : {}));
}

export const cancelPlacement = (): void => ui.set({ placement: null });
