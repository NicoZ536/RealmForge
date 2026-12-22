import { Button, Dialog } from '../kit';
import type { DialogProps } from '../shell/DialogHost';

export function BattleDialog({ onClose }: DialogProps<'battle'>) {
  return <Dialog title="Battle" onClose={onClose} footer={<Button onClick={onClose}>Weiter</Button>} />;
}
