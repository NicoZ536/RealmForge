import { dismissToast, goto, useUi } from '../../store';
import { Icon } from '../kit';

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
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
