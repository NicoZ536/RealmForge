import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function TechSheet({ onClose }: SheetProps<'tech'>) {
  return <Sheet title="Tech" onClose={onClose}>{null}</Sheet>;
}
