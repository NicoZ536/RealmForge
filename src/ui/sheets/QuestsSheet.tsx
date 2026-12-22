import { Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';

export function QuestsSheet({ onClose }: SheetProps<'quests'>) {
  return <Sheet title="Quests" onClose={onClose}>{null}</Sheet>;
}
