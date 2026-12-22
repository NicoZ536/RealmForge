import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function RegionSheet({ onClose }: SheetProps<'region'>) {
  return <Sheet title="Region" onClose={onClose}>{null}</Sheet>;
}
