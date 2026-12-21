import type { ProfessionDef, ProfessionId } from '../types';

export const PROFESSIONS: readonly ProfessionDef[] = [
  { id: 'woodcutter', name: 'Holzfäller', plural: 'Holzfäller', age: 0, wage: 0.12, description: 'Schlagen Holz in den Wäldern des Reiches.' },
  { id: 'miner', name: 'Bergarbeiter', plural: 'Bergarbeiter', age: 0, wage: 0.16, description: 'Fördern Stein, Lehm und Erze.' },
  { id: 'farmer', name: 'Bauer', plural: 'Bauern', age: 0, wage: 0.12, description: 'Bestellen Felder, hüten Vieh, fischen und jagen.' },
  { id: 'craftsman', name: 'Handwerker', plural: 'Handwerker', age: 1, wage: 0.2, description: 'Sägen, brennen, backen, weben und blasen Glas.' },
  { id: 'merchant', name: 'Händler', plural: 'Händler', age: 1, wage: 0.22, description: 'Halten Markt, Gasthaus und Kontor in Schwung.' },
  { id: 'scholar', name: 'Forscher', plural: 'Forscher', age: 1, wage: 0.3, description: 'Treiben Wissenschaft und Magie voran.' },
  { id: 'priest', name: 'Priester', plural: 'Priester', age: 1, wage: 0.2, description: 'Kümmern sich um Seele und Gesundheit.' },
  { id: 'soldier', name: 'Soldat', plural: 'Soldaten', age: 1, wage: 0.26, description: 'Besetzen Wachtürme und Kasernen.' },
  { id: 'smith', name: 'Schmied', plural: 'Schmiede', age: 2, wage: 0.28, description: 'Beherrschen Glut, Erz und Hammer.' },
  { id: 'steward', name: 'Verwalter', plural: 'Verwalter', age: 3, wage: 0.36, description: 'Führen Bücher, Bank und Botschaft.' },
];

export const PROFESSION_MAP = Object.fromEntries(PROFESSIONS.map((p) => [p.id, p])) as Record<ProfessionId, ProfessionDef>;
export const PROFESSION_IDS: readonly ProfessionId[] = PROFESSIONS.map((p) => p.id);
