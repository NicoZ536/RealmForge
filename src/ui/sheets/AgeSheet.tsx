import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function AgeSheet({ onClose }: SheetProps<'age'>) {
  return <Sheet title="Age" onClose={onClose}>{null}</Sheet>;
}
