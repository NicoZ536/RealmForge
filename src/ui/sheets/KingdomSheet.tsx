import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function KingdomSheet({ onClose }: SheetProps<'kingdom'>) {
  return <Sheet title="Kingdom" onClose={onClose}>{null}</Sheet>;
}
