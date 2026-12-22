/**
 * Notizzettel für den Augenblick, in dem die Seite verschwindet. IndexedDB schreibt nebenläufig; wird die Seite
 * neu geladen oder verlassen, bricht der Browser offene Transaktionen oft ab. localStorage schreibt dagegen sofort.
 * Eine Notiz gilt nur, bis derselbe Inhalt in der Datenbank steht; was übrig bleibt, holt der nächste Start nach.
 */
const PREFIX = 'realmforge:';
/** Jüngste Notiz je Schlüssel: Eine ältere darf sie nicht mehr streichen. */
const latest = new Map<string, symbol>();

/** Hinterlegt einen Wert. Rückgabe: streicht die Notiz wieder, sofern sie noch die jüngste ist. */
export function jot(key: string, value: unknown): () => void {
  const id = Symbol(key);
  latest.set(key, id);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Voll oder gesperrt: Dann muss der Weg über die Datenbank genügen. Eine veraltete Notiz wäre schlimmer als keine.
    erase(key);
  }
  return () => { if (latest.get(key) === id) erase(key); };
}

/** Übrig gebliebene Notiz oder null. Der Inhalt ist ungeprüft. */
export function readNote(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null');
  } catch {
    return null;
  }
}

export function erase(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch { /* kein localStorage, also auch keine Notiz */ }
}
