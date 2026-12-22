import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function WondersSheet({ onClose }: SheetProps<'wonders'>) {
  return <Sheet title="Wonders" onClose={onClose}>{null}</Sheet>;
}
