import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function BuildSheet({ onClose }: SheetProps<'build'>) {
  return <Sheet title="Build" onClose={onClose}>{null}</Sheet>;
}
