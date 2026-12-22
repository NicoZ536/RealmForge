import { dismissToast, goto, useSession, useUi } from '../../store';
import { Icon } from '../kit';

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const playing = useSession((s) => s.phase === 'playing');
  const onMap = useUi((s) => s.screen === 'kingdom' && s.sheets.length === 0 && s.dialogs.length === 0);
  return (
    <div className="toasts" data-low={playing && onMap} role="status" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" className="toast" data-tone={t.tone}
          onClick={() => {
            dismissToast(t.id);
            if (t.goto) goto(t.goto);
          }}>
          {t.icon && <Icon name={t.icon} size={24} />}
          <span>{t.text} {t.count > 1 && <b>×{t.count}</b>}</span>
        </button>
      ))}
    </div>
  );
}
