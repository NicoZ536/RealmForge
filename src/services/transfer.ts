/** Aus- und Einfuhr von Spielständen als Text („RF1.<Base64>.<Prüfsumme>“) oder Datei. */
import { checksum } from './checksum';
import { StorageError } from './errors';
import { parseState, type Loaded } from './storage';

const PREFIX = 'RF1.';
/** Weit über jedem echten Spielstand; schützt vor versehentlich gewählten Riesendateien. */
const MAX_TEXT = 12_000_000;
const MAX_JSON = 40_000_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function collect(stream: ReadableStream<Uint8Array>): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_JSON) {
      await reader.cancel();
      throw new Error('Inhalt zu groß');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const pipe = (bytes: Uint8Array<ArrayBuffer>, transform: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> =>
  collect(new Blob([bytes]).stream().pipeThrough(transform as unknown as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>));

/** Kodiert das JSON eines Zustands. Ohne CompressionStream entsteht unkomprimiertes Base64. */
export async function encodeSave(json: string): Promise<string> {
  let bytes: Uint8Array<ArrayBuffer> = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') bytes = await pipe(bytes, new CompressionStream('gzip'));
  return `${PREFIX}${toBase64(bytes)}.${checksum(json)}`;
}

const bad = (message: string, cause?: unknown) => new StorageError('badImport', message, { cause });

/** Entschlüsselt und prüft einen Exporttext vollständig (Prüfsumme, Migration, Aufbau). Verändert nichts. */
export async function decodeSave(text: string): Promise<Loaded & { json: string }> {
  if (text.length > MAX_TEXT) throw bad('Diese Datei ist viel zu groß für einen Spielstand.');
  // Messenger fügen gern Umbrüche und unsichtbare Zeichen ein.
  const clean = text.replace(/[^A-Za-z0-9+/=.]/g, '');
  const start = clean.indexOf(PREFIX);
  if (start < 0) throw bad('Das ist kein Realmforge-Spielstand. Der Text muss mit „RF1.“ beginnen.');
  const [body, sum] = clean.slice(start + PREFIX.length).split('.');
  if (!body || !sum) throw bad('Der Spielstand ist unvollständig. Kopiere den gesamten Text.');
  let json: string;
  try {
    let bytes = fromBase64(body);
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw bad('Dieser Browser kann den Spielstand nicht entpacken. Aktualisiere iOS und versuche es erneut.');
      bytes = await pipe(bytes, new DecompressionStream('gzip'));
    }
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw bad('Der Spielstand ist unvollständig oder wurde verändert.', error);
  }
  if (checksum(json) !== sum.slice(0, 14)) throw bad('Der Spielstand ist unvollständig oder wurde verändert.');
  return { ...parseState(json), json };
}

export interface ExportFile { text: string; fileName: string }

const two = (n: number) => String(n).padStart(2, '0');

/** Dateiname wie „realmforge-eichental-2026-05-17.txt“. */
export function exportFileName(kingdom: string, now: Date): string {
  const umlauts: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
  const slug = kingdom.normalize('NFC').toLowerCase().replace(/[äöüß]/g, (c) => umlauts[c] ?? c).normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  return `realmforge-${slug || 'reich'}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.txt`;
}

/** Öffnet auf iOS das Teilen-Menü, sonst startet ein Download. Direkt aus einem Tippen heraus aufrufen. */
export async function shareExport({ text, fileName }: ExportFile): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([text], fileName, { type: 'text/plain' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Realmforge-Spielstand' });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Teilen verweigert (z. B. abgelaufene Tippgeste): herunterladen.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Älterer Weg für Browser ohne Zwischenablage-Recht.
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;opacity:0;font-size:16px';
    document.body.append(field);
    field.select();
    field.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  }
}
