/** Übersetzt Signale der Simulation in Töne, Meldungen und Dialoge. */
import { audio } from '../audio';
import { ACHIEVEMENT_MAP } from '../game/data/achievements';
import { BUILDING_MAP } from '../game/data/buildings';
import { QUEST_MAP } from '../game/data/quests';
import { REGION_MAP } from '../game/data/regions';
import { TECH_MAP } from '../game/data/techs';
import { WONDER_MAP } from '../game/data/wonders';
import { derived } from '../game/engine/derived';
import type { GameSignal, ResourceId } from '../game/types';
import { game } from './game';
import { extendToast, pushDialog, toast } from './ui';

type Listener = (signal: GameSignal) => void;
const listeners = new Set<Listener>();

/** Für Partikel, Zahlenflug u. Ä.: jedes Signal des laufenden Spiels (nicht die aus dem Nachlauf). */
export function onSignal(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const GATHER_SOUND: Partial<Record<ResourceId, Parameters<typeof audio.play>[0]>> = {
  wood: 'gather_wood', stone: 'gather_stone', food: 'gather_food', gold: 'gather_gold', clay: 'gather_clay', fiber: 'gather_fiber',
};

export function presentSignal(signal: GameSignal): void {
  present(signal);
  for (const listener of listeners) {
    try { listener(signal); } catch (error) { console.error('[Signal]', error); }
  }
}

/** Letzte Fertigmeldung eines Baus; erfüllt derselbe Bau eine Aufgabe, steht beides in einer Meldung. */
const lastBuilt = { toast: 0, at: -Infinity };
const SAME_MOMENT = 3;

function present(signal: GameSignal): void {
  const state = game.peek();
  switch (signal.type) {
    case 'gathered':
      audio.play(GATHER_SOUND[signal.res] ?? 'tap');
      if (signal.crit) audio.play('crit');
      audio.haptic(signal.crit ? 'success' : 'tap');
      break;
    case 'buildStarted':
      audio.play('build_start');
      break;
    case 'buildDone':
    case 'upgradeDone': {
      const building = state && derived(state).byUid.get(signal.uid);
      if (!building) break;
      const def = BUILDING_MAP[building.type];
      if (def.category === 'decor') {
        audio.play('place');
        break;
      }
      audio.play(signal.type === 'buildDone' ? 'build_done' : 'upgrade');
      lastBuilt.at = state.time;
      lastBuilt.toast = toast(signal.type === 'buildDone' ? `${def.name} ist fertig` : `${def.name} erreicht Stufe ${building.level}`, { tone: 'good', icon: `building:${building.type}` });
      break;
    }
    case 'researchDone': {
      const def = TECH_MAP[signal.tech];
      toast(`Erforscht: ${def?.name ?? 'neue Erkenntnis'}`, { tone: 'good', goto: 'research', sound: 'research', ...(def ? { icon: `tech:${def.branch}` } : {}) });
      break;
    }
    case 'questReady': {
      const text = `Aufgabe erfüllt: ${QUEST_MAP[signal.quest]?.name ?? ''}`;
      if (state && Math.abs(state.time - lastBuilt.at) <= SAME_MOMENT && extendToast(lastBuilt.toast, text, 'quests')) {
        lastBuilt.at = -Infinity;
        audio.play('quest_ready');
        break;
      }
      toast(text, { tone: 'good', icon: 'ui:quest', goto: 'quests', sound: 'quest_ready' });
      break;
    }
    case 'questDone':
      audio.play('quest');
      audio.haptic('success');
      break;
    case 'levelUp':
      audio.play('levelup');
      audio.haptic('success');
      pushDialog({ kind: 'levelUp', level: signal.level, from: signal.level - 1 });
      break;
    case 'ageUp':
      audio.play('ageup');
      audio.haptic('heavy');
      pushDialog({ kind: 'ageUp', age: signal.age });
      break;
    case 'event':
      audio.play('event');
      pushDialog({ kind: 'event', uid: signal.uid });
      break;
    case 'regionDiscovered':
      toast(`Entdeckt: ${REGION_MAP[signal.region].name}`, { tone: 'good', icon: 'nav:map', goto: 'regions', sound: 'discover' });
      break;
    case 'battle': {
      const report = state?.military.reports.find((r) => r.id === signal.report);
      if (!report) break;
      // Den Ausgang verkündet erst der Schlachtbericht nach dem Gefecht.
      pushDialog({ kind: 'battle', report: report.id });
      break;
    }
    case 'achievement':
      toast(`Errungenschaft: ${ACHIEVEMENT_MAP[signal.id]?.name ?? ''} ${signal.tier > 1 ? `(Stufe ${signal.tier})` : ''}`.trim(), { tone: 'good', icon: 'ui:trophy', goto: 'quests', sound: 'quest' });
      break;
    case 'wonderStage': {
      const def = WONDER_MAP[signal.wonder];
      toast(`${def.name}: „${def.stages[signal.stage - 1]?.name ?? 'Etappe'}“ vollendet`, { tone: 'good', icon: 'ui:star', goto: 'wonders', sound: 'ageup' });
      break;
    }
    case 'rush':
      toast('Fleißrausch! Jeder Handgriff bringt jetzt mehr ein', { tone: 'good', icon: 'ui:sparkle', sound: 'rush' });
      audio.haptic('heavy');
      break;
    case 'coins':
      audio.play('coins');
      break;
    case 'notice':
      toast(signal.text, { tone: signal.tone, ...(signal.icon ? { icon: signal.icon } : {}), ...(signal.tone === 'bad' ? { sound: 'warn' as const } : {}) });
      break;
  }
}

/** Nach kurzer Abwesenheit ohne Bericht: nur melden, was eine Reaktion braucht, und ohne Lärm. */
export function presentQuietly(signals: readonly GameSignal[]): void {
  const state = game.peek();
  if (!state) return;
  for (const s of signals) {
    if (s.type === 'event' && state.events.pending.some((p) => p.uid === s.uid)) pushDialog({ kind: 'event', uid: s.uid });
    if (s.type === 'battle' && state.military.reports.some((r) => r.id === s.report)) pushDialog({ kind: 'battle', report: s.report });
    if (s.type === 'levelUp') pushDialog({ kind: 'levelUp', level: s.level, from: s.level - 1 });
    if (s.type === 'notice') toast(s.text, { tone: s.tone, ...(s.icon ? { icon: s.icon } : {}) });
    if (s.type === 'researchDone') toast(`Erforscht: ${TECH_MAP[s.tech]?.name ?? ''}`, { tone: 'good', goto: 'research' });
  }
}
