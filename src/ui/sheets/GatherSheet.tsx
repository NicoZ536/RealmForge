import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function GatherSheet({ onClose }: SheetProps<'gather'>) {
  return <Sheet title="Gather" onClose={onClose}>{null}</Sheet>;
}
