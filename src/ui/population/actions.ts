import { ECONOMY } from '../../game/data/balance';
import { setTax } from '../../game/systems/economy';
import type { TaxLevel } from '../../game/types';
import { act, confirm, openScreen, openSheet, toast } from '../../store';
import type { LeverAction } from './levers';

export function chooseTax(level: TaxLevel): void {
  if (act((state) => setTax(state, level), { sound: 'coins' }).ok) toast(`Steuersatz: ${ECONOMY.taxNames[level]}`, { icon: 'res:gold' });
}

/** Führt einen Hebel aus oder bringt dich dorthin, wo du ihn umlegst. */
export function pull(action: LeverAction, summary = ''): void {
  switch (action.kind) {
    case 'building': openSheet('building', { uid: action.uid }); break;
    case 'build': openSheet('build', { category: action.category }); break;
    case 'resource': openSheet('resource', { res: action.res }); break;
    case 'workers': openScreen('population', 'workers'); break;
    case 'professions': openScreen('population', 'professions'); break;
    case 'economy': openScreen('economy'); break;
    // Wirkt sofort und dauerhaft auf die Kasse, deshalb mit Rückfrage.
    case 'tax':
      void confirm({ title: 'Steuern senken?', text: summary, confirm: `Auf „${ECONOMY.taxNames[action.level]}“ senken`, icon: 'res:gold' }).then((yes) => { if (yes) chooseTax(action.level); });
      break;
  }
}
