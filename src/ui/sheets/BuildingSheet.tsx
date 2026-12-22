import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function BuildingSheet({ onClose }: SheetProps<'building'>) {
  return <Sheet title="Building" onClose={onClose}>{null}</Sheet>;
}
