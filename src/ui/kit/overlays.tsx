import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './controls';

/** Schließt per Escape (Desktop) und setzt den Fokus in das Overlay. */
function useOverlay(onClose: (() => void) | undefined) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, []);
  return ref;
}

/** Von unten einfahrendes Blatt; am Kopf nach unten ziehen oder daneben tippen schließt es. */
export function Sheet({ title, sub, lead, onClose, footer, children }: {
  title: ReactNode; sub?: ReactNode; /** Bild oder Icon links. */ lead?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode;
}) {
  const ref = useOverlay(onClose);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  return (
    <>
      <div className="k-backdrop" onClick={onClose} aria-hidden />
      <div className="k-sheet" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={ref} tabIndex={-1}
        style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: dragging ? 'none' : 'transform 0.15s', outline: 'none' }}>
        <div className="k-sheet__head"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            start.current = e.clientY;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => { if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current)); }}
          onPointerUp={() => { start.current = null; setDragging(false); if (drag > 80) onClose(); setDrag(0); }}
          onPointerCancel={() => { start.current = null; setDragging(false); setDrag(0); }}>
          <span className="k-sheet__grip" aria-hidden />
          {lead}
          <div className="k-sheet__title">{title}{sub && <span className="k-sheet__sub">{sub}</span>}</div>
          <IconButton icon="ui:close" label="Schließen" onClick={onClose} />
        </div>
        <div className="k-sheet__body">{children}</div>
        {footer && <div className="k-sheet__foot">{footer}</div>}
      </div>
    </>
  );
}

/** Mittiger Dialog. Ohne `onClose` muss eine Schaltfläche gewählt werden. */
export function Dialog({ title, onClose, footer, children, hero }: {
  title?: ReactNode; onClose?: () => void; footer?: ReactNode; children?: ReactNode; /** Randloses Bild oben. */ hero?: ReactNode;
}) {
  const ref = useOverlay(onClose);
  return (
    <div className="k-dialog-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="k-dialog" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={ref} tabIndex={-1} style={{ outline: 'none' }}>
        {hero}
        {title && <h2 className="k-dialog__title">{title}</h2>}
        <div className="k-dialog__body">{children}</div>
        {footer && <div className="k-dialog__foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Bildschirm mit Kopfzeile und optionalen Reitern. */
export function Screen({ title, aside, tabs, children, bodyKey }: { title: ReactNode; aside?: ReactNode; tabs?: ReactNode; children: ReactNode; /** Wechsel setzt die Scrollposition zurück. */ bodyKey?: string }) {
  return (
    <div className="k-screen">
      <header className="k-screen__head"><h1>{title}</h1>{aside}</header>
      {tabs}
      <div className="k-screen__body" key={bodyKey}>{children}</div>
    </div>
  );
}
