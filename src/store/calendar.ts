const two = (n: number) => String(n).padStart(2, '0');

/** Örtlicher Kalendertag, z. B. „2026-05-17“. */
export const dayKey = (now: Date): string => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

/** Örtliche Kalenderwoche nach ISO 8601, z. B. „2026-W20“ (Montag bis Sonntag). */
export function weekKey(now: Date): string {
  // Der Donnerstag bestimmt, zu welchem Jahr eine Woche gehört. UTC umgeht die Zeitumstellung.
  const day = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const week = Math.ceil(((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${two(week)}`;
}
