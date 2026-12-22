import { dismissToast, goto, useDialog, useSession, useUi } from '../../store';
import { Icon } from '../kit';

/**
 * Kurze Meldungen. Auf der Karte stehen bis zu drei unter dem Aufgabenband; über Blättern und Listen nur die neueste,
 * unten über Fußzeile oder Navigation, damit Titel, Reiter und Schließen-Knopf frei bleiben. Hinter Dialogen warten sie.
 */
export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const playing = useSession((s) => s.phase === 'playing');
  const sheet = useUi((s) => s.sheets.length > 0);
  const map = useUi((s) => s.screen === 'kingdom');
  const dialog = useDialog() !== null;
  const place = dialog ? 'dialog' : sheet ? 'sheet' : !playing ? 'menu' : map ? 'map' : 'screen';
  const waiting = dialog ? toasts.filter((t) => t.urgent) : toasts;
  const shown = place === 'map' || place === 'menu' ? waiting : waiting.slice(-1);
  return (
    <div className="toasts" data-place={place} role="status" aria-live="polite">
      {shown.map((t) => {
        const jump = dialog ? null : t.goto;
        const body = (
          <>
            {t.icon && <Icon name={t.icon} size={24} />}
            <span>{t.text} {t.count > 1 && <b>×{t.count}</b>}</span>
          </>
        );
        // Reine Mitteilungen fangen keine Tipps ab, die dem Knopf darunter gelten.
        return jump
          ? <button key={t.id} type="button" className="toast" data-tone={t.tone} onClick={() => { dismissToast(t.id); goto(jump); }}>{body}</button>
          : <div key={t.id} className="toast" data-tone={t.tone}>{body}</div>;
      })}
    </div>
  );
}
