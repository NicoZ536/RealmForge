/** Eigene Blätter des Wirtschaftsbereichs. Eingetragen in ui/shell/SheetHost.tsx. */
import type { ResourceId } from '../../game/types';

declare module '../../store/ui' {
  interface SheetMap {
    /** Kaufen und Verkaufen einer Ware auf dem Markt. */
    trade: { res: ResourceId; mode?: 'sell' | 'buy' };
    /** Neue Handelsroute anlegen oder (mit `id`) eine bestehende ändern. */
    route: { id?: number };
  }
}
