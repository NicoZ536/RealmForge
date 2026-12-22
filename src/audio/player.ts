import { compose, type Piece, type Style } from './composer';
import type { Band, PieceOutput } from './instruments';

/** Töne werden so weit im Voraus geplant, dass kurze Ruckler des Hauptthreads unhörbar bleiben. */
const LOOKAHEAD = 1.2;
/** Zahl der Stücke je Besetzung (0 = Leitthema); klein genug, dass Melodien wiedererkannt werden. */
const REPERTOIRE = 6;

/** Spielt Stück um Stück mit ruhigen Pausen dazwischen. */
export class MusicPlayer {
  private readonly band: Band;
  private style: Style | null = null;
  private calm = false;
  private piece: Piece | null = null;
  private output: PieceOutput | null = null;
  private start = 0;
  private index = 0;
  /** Kontextzeit, ab der das nächste Stück beginnt. */
  private nextAt = 0;
  private played: number[] = [];

  constructor(band: Band) {
    this.band = band;
  }

  /** Neue Besetzung blendet das laufende Stück aus; der Wechsel Tag/Nacht wirkt erst beim nächsten Stück. */
  setStyle(style: Style, calm: boolean, now: number): void {
    this.calm = calm;
    if (style === this.style) return;
    const first = this.style === null;
    this.style = style;
    this.played = [];
    this.stop(2.5);
    this.nextAt = now + (first ? 0.6 : 3);
  }

  stop(fade: number): void {
    if (this.output) this.band.closePiece(this.output, fade);
    this.output = null;
    this.piece = null;
  }

  /** Plant alles, was bis `now + LOOKAHEAD` erklingt. Regelmäßig aufrufen. */
  pump(now: number, lookahead = LOOKAHEAD): void {
    if (this.style === null) return;
    if (!this.piece) {
      if (now + 0.1 < this.nextAt) return;
      this.piece = compose(this.style, this.pickNumber(), this.calm);
      this.output = this.band.openPiece();
      this.start = Math.max(now + 0.15, this.nextAt);
      this.index = 0;
    }
    const { notes, bpm, beats } = this.piece;
    const beat = 60 / bpm;
    for (; this.index < notes.length; this.index++) {
      const note = notes[this.index];
      if (!note) break;
      const at = this.start + note.t * beat;
      if (at > now + lookahead) return;
      // Nach einem langen Stillstand Verpasstes auslassen statt gebündelt nachzuspielen.
      if (at < now - 0.05) continue;
      const human = (Math.random() - 0.5) * 0.014;
      this.band.play({ voice: note.voice, midi: note.midi, at: Math.max(now, at + human), dur: note.d * beat, vel: note.v * (0.93 + Math.random() * 0.14) });
    }
    const end = this.start + beats * beat;
    if (now < end + 2) return;
    // Ausgeklungen: Kanäle freigeben und Ruhe lassen.
    this.stop(0.1);
    this.nextAt = now + (this.style === 'menu' ? 5 : 16) + Math.random() * (this.style === 'menu' ? 4 : 20);
  }

  /** Leitthema zuerst, danach zufällig ohne unmittelbare Wiederholung. */
  private pickNumber(): number {
    const last = this.played.at(-1);
    if (last === undefined) {
      this.played = [0];
      return 0;
    }
    if (this.played.length >= REPERTOIRE) this.played = [last];
    const open = Array.from({ length: REPERTOIRE }, (_, i) => i).filter((i) => !this.played.includes(i));
    const next = open[Math.floor(Math.random() * open.length)] ?? 0;
    this.played.push(next);
    return next;
  }
}
