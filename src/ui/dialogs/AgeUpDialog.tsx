import { Button, Dialog } from '../kit';
import type { DialogProps } from '../shell/DialogHost';

export function AgeUpDialog({ onClose }: DialogProps<'ageUp'>) {
  return <Dialog title="AgeUp" onClose={onClose} footer={<Button onClick={onClose}>Weiter</Button>} />;
}
