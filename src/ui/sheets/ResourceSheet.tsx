import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function ResourceSheet({ onClose }: SheetProps<'resource'>) {
  return <Sheet title="Resource" onClose={onClose}>{null}</Sheet>;
}
