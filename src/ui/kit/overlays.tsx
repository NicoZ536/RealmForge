import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './controls';

// ───────────────────────────── Stapel der Überlagerungen ─────────────────────────────

interface Layer { el: HTMLElement; /** Dialoge liegen stets über Blättern, gleich wann sie erscheinen. */ rank: number; close: () => void }
const layers: Layer[] = [];
let silenced: HTMLElement[] = [];

/** Alles außerhalb der obersten Überlagerung ist weder mit der Tastatur noch für Vorleseprogramme erreichbar. Meldungen und der tippbare Schleier bleiben. */
function silence(): void {
  for (const el of silenced) el.inert = false;
  silenced = [];
  const top = layers[layers.length - 1];
  if (!top) return;
  for (let el: HTMLElement = top.el; el.parentElement && !el.classList.contains('stage') && el !== document.body; el = el.parentElement) {
    for (const other of el.parentElement.children) {
      if (other === el || !(other instanceof HTMLElement) || other.inert || other.matches('.toasts, .k-backdrop, script, style')) continue;
      other.inert = true;
      silenced.push(other);
    }
  }
}

/** Escape gilt nur der obersten Überlagerung; ohne eigenes Schließen (Pflichtentscheidung) geschieht nichts. */
function onEscape(e: KeyboardEvent): void {
  if (e.key === 'Escape') layers[layers.length - 1]?.close();
}

/** Legt die Überlagerung auf den Stapel, sperrt alles darunter und setzt den Fokus hinein. */
function useOverlay(rank: number, onClose: (() => void) | undefined) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const previous = document.activeElement as HTMLElement | null;
    const layer: Layer = { el, rank, close: () => close.current?.() };
    const above = layers.findIndex((l) => l.rank > rank);
    layers.splice(above < 0 ? layers.length : above, 0, layer);
    if (layers.length === 1) window.addEventListener('keydown', onEscape);
    silence();
    if (layers[layers.length - 1] === layer) el.focus({ preventScroll: true });
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) window.removeEventListener('keydown', onEscape);
      silence();
      previous?.focus?.({ preventScroll: true });
    };
  }, [rank]);
  return ref;
}

/** Meldet der Bühne die Höhe der Fußzeile, damit Meldungen darüber statt darauf erscheinen. */
function useFootHeight(present: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, host = el?.closest<HTMLElement>('.stage');
    if (!present || !el || !host) return;
    const measure = () => host.style.setProperty('--sheet-foot', `${el.offsetHeight}px`);
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    return () => {
      watch?.disconnect();
      host.style.removeProperty('--sheet-foot');
    };
  }, [present]);
  return ref;
}

/** Von unten einfahrendes Blatt; am Kopf nach unten ziehen oder daneben tippen schließt es. */
export function Sheet({ title, sub, lead, onClose, footer, children }: {
  title: ReactNode; sub?: ReactNode; /** Bild oder Icon links. */ lead?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode;
}) {
  const ref = useOverlay(0, onClose);
  const foot = useFootHeight(Boolean(footer));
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
        {footer && <div className="k-sheet__foot" ref={foot}>{footer}</div>}
      </div>
    </>
  );
}

/** Mittiger Dialog. Ohne `onClose` muss eine Schaltfläche gewählt werden. */
export function Dialog({ title, label, onClose, footer, children, hero }: {
  title?: ReactNode; /** Vorlesename, wenn die Überschrift im Bild steht. */ label?: string; onClose?: () => void; footer?: ReactNode; children?: ReactNode; /** Randloses Bild oben. */ hero?: ReactNode;
}) {
  const ref = useOverlay(1, onClose);
  return (
    <div className="k-dialog-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="k-dialog" role="dialog" aria-modal="true" aria-label={label ?? (typeof title === 'string' ? title : undefined)} ref={ref} tabIndex={-1} style={{ outline: 'none' }}>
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
