/** „Weniger Bewegung“: Einstellung des Spiels oder des Geräts. Eine Quelle für Stile, Animationen und Zeichenflächen. */
const CLASS = 'reduced-motion', QUERY = '(prefers-reduced-motion: reduce)';

const system = (): MediaQueryList | null => (typeof matchMedia === 'function' ? matchMedia(QUERY) : null);

/** Verlangt schon das Gerät weniger Bewegung? */
export const systemCalm = (): boolean => system()?.matches === true;

/** Soll gerade alles ruhig bleiben? Gilt sofort, auch wenn die Einstellung mitten im Spiel wechselt. */
export const calm = (): boolean => document.documentElement.classList.contains(CLASS) || systemCalm();

/** Hält die Klasse am Dokument aktuell: `wanted` aus den Einstellungen oder der Wunsch des Geräts. Liefert das Aufräumen. */
export function followMotion(wanted: boolean): () => void {
  const query = system();
  const apply = () => { document.documentElement.classList.toggle(CLASS, wanted || query?.matches === true); };
  apply();
  query?.addEventListener?.('change', apply);
  return () => query?.removeEventListener?.('change', apply);
}
