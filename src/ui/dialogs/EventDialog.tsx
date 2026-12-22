import { Button, Dialog } from '../kit';
import type { DialogProps } from '../shell/DialogHost';

export function EventDialog({ onClose }: DialogProps<'event'>) {
  return <Dialog title="Event" onClose={onClose} footer={<Button onClick={onClose}>Weiter</Button>} />;
}
