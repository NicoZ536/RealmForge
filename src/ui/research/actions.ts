import { TECH_MAP } from '../../game/data/techs';
import { respecCost, resetTalents } from '../../game/systems/progression';
import { cancelResearch } from '../../game/systems/research';
import { act, confirm, game } from '../../store';
import { long } from '../../utils/format';
import { cancelledWith } from './model';

/** Bricht nach Rückfrage ab und nennt, was dabei verloren geht. */
export async function askCancelResearch(id: string): Promise<void> {
  const state = game.getState();
  const def = TECH_MAP[id];
  const entry = state.research.queue.find((q) => q.tech === id);
  if (!def || !entry) return;
  const others = cancelledWith(state, id).map((t) => `„${t.name}“`);
  const text = [
    entry.progress > 0 ? 'Der bisherige Fortschritt geht verloren.' : 'Die Forschung verlässt die Reihe.',
    others.length === 1 ? `${others[0]} baut darauf auf und wird ebenfalls gestrichen.` : others.length > 1 ? `${others.slice(0, -1).join(', ')} und ${others[others.length - 1]} bauen darauf auf und werden ebenfalls gestrichen.` : '',
    'Die Kosten erhältst du zurück, soweit deine Lager Platz haben.',
  ].filter(Boolean).join(' ');
  const yes = await confirm({ title: `${def.name} abbrechen?`, text, confirm: 'Forschung abbrechen', cancel: 'Weiterforschen', danger: true, icon: `tech:${def.branch}` });
  if (yes) act((s) => cancelResearch(s, id), { sound: 'close' });
}

export async function askRespec(): Promise<void> {
  const cost = respecCost(game.getState());
  const yes = await confirm({
    title: 'Talente neu verteilen?', text: `Alle gelernten Talente werden zurückgesetzt, du erhältst jeden Punkt zurück. Das kostet ${long(cost)} Gold.`,
    confirm: 'Neu verteilen', danger: true, icon: 'ui:rotate',
  });
  if (yes) act(resetTalents, { sound: 'research' });
}
