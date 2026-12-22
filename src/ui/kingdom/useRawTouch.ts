import { useEffect, useRef } from 'react';

/** Schnelles Tippen auf `[data-raw]`: ohne Lupe, Doppeltipp-Zoom und verzögerte Klicks. Zeigerereignisse je Finger bleiben erhalten. */
export function useRawTouch<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const stop = (e: TouchEvent) => { if (e.cancelable && (e.target as Element).closest('[data-raw]')) e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    return () => el.removeEventListener('touchstart', stop);
  }, []);
  return ref;
}
