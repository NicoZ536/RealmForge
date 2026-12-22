import { Button, Dialog } from '../kit';
import type { DialogProps } from '../shell/DialogHost';

export function OfflineDialog({ onClose }: DialogProps<'offline'>) {
  return <Dialog title="Offline" onClose={onClose} footer={<Button onClick={onClose}>Weiter</Button>} />;
}
