import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Hängt ein eigenes Blatt über den ganzen Spielrahmen, damit es Kopfleiste und Navigation überdeckt. */
export function Layer({ children }: { children: ReactNode }) {
  const [host] = useState(() => document.querySelector('.shell') ?? document.body);
  return createPortal(children, host);
}
