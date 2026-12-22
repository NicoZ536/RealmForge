export type StorageErrorCode =
  | 'unavailable' // kein Zugriff auf den Gerätespeicher
  | 'quota' // Speicher voll
  | 'missing' // Platz ist leer
  | 'corrupt' // Prüfsumme oder Aufbau beschädigt
  | 'tooNew' // von einer neueren Spielversion
  | 'conflict' // ein anderer Tab hat diesen Platz übernommen
  | 'badImport'; // eingegebener Text ist kein Spielstand

/** Speicherfehler mit deutscher, direkt anzeigbarer `message`. */
export class StorageError extends Error {
  readonly code: StorageErrorCode;
  constructor(code: StorageErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
    this.code = code;
  }
}

export const toStorageError = (error: unknown): StorageError =>
  error instanceof StorageError ? error : new StorageError('unavailable', 'Beim Speichern ist ein unerwarteter Fehler aufgetreten.', { cause: error });
