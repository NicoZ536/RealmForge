import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function LogSheet({ onClose }: SheetProps<'log'>) {
  return <Sheet title="Log" onClose={onClose}>{null}</Sheet>;
}
