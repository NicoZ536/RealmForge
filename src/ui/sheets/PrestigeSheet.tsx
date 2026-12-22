import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function PrestigeSheet({ onClose }: SheetProps<'prestige'>) {
  return <Sheet title="Prestige" onClose={onClose}>{null}</Sheet>;
}
