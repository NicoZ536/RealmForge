import { Button, Dialog } from '../kit';
import type { DialogProps } from '../shell/DialogHost';

export function LevelUpDialog({ onClose }: DialogProps<'levelUp'>) {
  return <Dialog title="LevelUp" onClose={onClose} footer={<Button onClick={onClose}>Weiter</Button>} />;
}
