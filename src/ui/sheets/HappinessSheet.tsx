import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function HappinessSheet({ onClose }: SheetProps<'happiness'>) {
  return <Sheet title="Happiness" onClose={onClose}>{null}</Sheet>;
}
