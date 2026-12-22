import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function SettingsSheet({ onClose }: SheetProps<'settings'>) {
  return <Sheet title="Settings" onClose={onClose}>{null}</Sheet>;
}
