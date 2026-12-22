import type { ComponentType } from 'react';
import { closeDialog, useDialog, type DialogEntry } from '../../store';
import { AgeUpDialog } from '../dialogs/AgeUpDialog';
import { BattleDialog } from '../dialogs/BattleDialog';
import { EventDialog } from '../dialogs/EventDialog';
import { LevelUpDialog } from '../dialogs/LevelUpDialog';
import { OfflineDialog } from '../dialogs/OfflineDialog';
import { Button, Dialog, Icon } from '../kit';

type Kind = Exclude<DialogEntry['kind'], 'confirm'>;
/** Dialoge erhalten die Felder ihres Eintrags und `onClose`; sie rendern selbst ein <Dialog>. */
export type DialogProps<K extends Kind> = Omit<Extract<DialogEntry, { kind: K }>, 'kind' | 'id'> & { onClose: () => void };

const DIALOGS: { [K in Kind]: ComponentType<DialogProps<K>> } = {
  offline: OfflineDialog, ageUp: AgeUpDialog, levelUp: LevelUpDialog, battle: BattleDialog, event: EventDialog,
};

export function DialogHost() {
  const dialog = useDialog();
  if (!dialog) return null;
  if (dialog.kind === 'confirm') {
    const { title, text, confirm = 'Ja', cancel = 'Abbrechen', danger, icon } = dialog.options;
    return (
      <Dialog key={dialog.id} title={title} onClose={() => closeDialog(dialog.id, false)}
        footer={<>
          <Button onClick={() => closeDialog(dialog.id, false)}>{cancel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => closeDialog(dialog.id, true)}>{confirm}</Button>
        </>}>
        {icon && <div style={{ display: 'grid', placeItems: 'center', padding: 6 }}><Icon name={icon} size={48} /></div>}
        <p style={{ textAlign: 'center' }}>{text}</p>
      </Dialog>
    );
  }
  const { kind, id, ...fields } = dialog;
  const Content = DIALOGS[kind] as ComponentType<Record<string, unknown>>;
  return <Content key={id} {...fields} onClose={() => closeDialog(id)} />;
}
