import { session, toast } from '../../store';

/** Sichert das laufende Reich und sagt ehrlich, was das wert ist: Ohne dauerhaften Speicher hält es nur bis zum Schließen. */
export async function saveAndTell(): Promise<boolean> {
  const saved = await session.saveNow();
  const { persistent, saveError } = session.getState();
  if (!saved) toast(saveError ?? 'Das Sichern ist nicht gelungen', { tone: 'bad', icon: 'ui:warning', sound: 'error' });
  else if (persistent) toast('Dein Reich ist gesichert', { tone: 'good', icon: 'ui:save', sound: 'place' });
  else toast('Nur gesichert, bis du die Seite schließt. Exportiere dein Reich, um es zu behalten.', { icon: 'ui:warning', sound: 'place' });
  return saved;
}
