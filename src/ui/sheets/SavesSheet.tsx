import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function SavesSheet({ onClose }: SheetProps<'saves'>) {
  return <Sheet title="Saves" onClose={onClose}>{null}</Sheet>;
}
