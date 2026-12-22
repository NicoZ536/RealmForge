/** Gemeinsame Grundlage: Test mit Fehlerwächter sowie die Handgriffe, die fast jeder Ablauf braucht. */
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { realmText, type RealmOptions } from './realm';

export { expect };

/** Jeder Test scheitert an Konsolenfehlern, unbehandelten Ausnahmen und fehlgeschlagenen Anfragen. */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ context }, use) => {
    const problems: string[] = [];
    context.on('console', (m) => { if (m.type() === 'error') problems.push(`Konsole: ${m.text()}`); });
    context.on('weberror', (e) => problems.push(`Ausnahme: ${e.error().stack ?? e.error().message}`));
    context.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
    await use(problems);
    expect(problems, 'Fehler im Browser').toEqual([]);
  }, { auto: true }],
});

export type Area = 'kingdom' | 'economy' | 'population' | 'research' | 'map';
export const AREAS: readonly { id: Area; name: string; title: string | null; tabs: readonly string[] }[] = [
  { id: 'kingdom', name: 'Königreich', title: null, tabs: [] },
  { id: 'economy', name: 'Wirtschaft', title: 'Wirtschaft', tabs: ['Übersicht', 'Lager', 'Betriebe', 'Handel', 'Finanzen'] },
  { id: 'population', name: 'Volk', title: 'Volk', tabs: ['Übersicht', 'Arbeiter', 'Berufe'] },
  { id: 'research', name: 'Forschung', title: 'Forschung', tabs: ['Forschungsbaum', 'Talente'] },
  { id: 'map', name: 'Karte', title: 'Weltkarte', tabs: ['Regionen', 'Diplomatie', 'Militär'] },
];

export const nav = (page: Page, area: Area): Locator => page.getByTestId(`nav-${area}`);
/** Oberstes Blatt oder oberster Dialog mit diesem Titel. */
export const panel = (page: Page, title: string | RegExp): Locator => page.getByRole('dialog', { name: title });
/** Reiter der obersten Ebene; die Forschungszweige bilden eine eigene Liste. */
export const tab = (page: Page, name: string): Locator => page.locator('.k-tabs').getByRole('tab', { name });

/** Fester Zufall im Browser: Landschaft, Glückstreffer und Namensvorschläge sind in jedem Lauf gleich. */
const seedRandom = (page: Page): Promise<unknown> => page.addInitScript(() => {
  let seed = 20_260_517;
  Math.random = () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    return seed / 2 ** 32;
  };
});

export async function openMenu(page: Page): Promise<void> {
  await seedRandom(page);
  await page.goto('./');
  await expect(page.getByTestId('main-menu')).toBeVisible();
}

export async function newGame(page: Page, kingdom = 'Eichenfurt', ruler = 'Mira'): Promise<void> {
  await openMenu(page);
  await page.getByTestId('new-game').tap();
  await page.getByTestId('kingdom-name').fill(kingdom);
  await page.getByTestId('ruler-name').fill(ruler);
  await page.getByTestId('start-game').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
  // Erst wenn das erste Bild steht, gibt es auf der Karte etwas anzutippen.
  await expect(page.getByTestId('kingdom')).toHaveAttribute('data-ready', 'true');
}

/** Spielt einen Exporttext über „Spielstände → Spielstand einspielen“ ein; das Menü ist danach wieder frei. */
export async function importText(page: Page, text: string): Promise<void> {
  await page.getByTestId('open-saves').tap();
  await page.getByTestId('open-import').tap();
  await page.getByTestId('import-text').fill(text);
  await page.getByTestId('import-check').tap();
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByTestId('import-apply').tap();
  await expect(panel(page, 'Spielstände')).toBeVisible();
}

/** Beginnt mit einem fortgeschrittenen Reich, eingespielt über die Oberfläche. */
export async function startRealm(page: Page, options: RealmOptions): Promise<void> {
  const text = await realmText(options);
  await openMenu(page);
  await importText(page, text);
  await panel(page, 'Spielstände').getByRole('button', { name: 'Weiterspielen' }).tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
}

export async function closePanel(page: Page, title: string | RegExp): Promise<void> {
  const open = panel(page, title);
  await open.getByRole('button', { name: 'Schließen', exact: true }).tap();
  await expect(open).toBeHidden();
}

/** Bestand laut Kopfleiste (ganze Einheiten, ungekürzt). */
export async function stock(page: Page, res: 'gold' | 'wood' | 'stone' | 'food'): Promise<number> {
  const label = await page.getByTestId(`top-${res}`).getAttribute('aria-label');
  return Number(/: (\d+)$/.exec(label ?? '')?.[1] ?? Number.NaN);
}

export async function gather(page: Page, id: string, times: number): Promise<void> {
  const key = page.getByTestId(`gather-${id}`);
  for (let i = 0; i < times; i++) await key.tap();
}

/** Nichts ragt seitlich heraus: weder die Seite noch ein Inhalt eines senkrecht scrollenden Bereichs. */
export async function expectNoOverflow(page: Page, where: string): Promise<void> {
  const found = await page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) out.push(`Seite: ${root.scrollWidth} > ${root.clientWidth}`);
    for (const el of document.querySelectorAll<HTMLElement>('.topbar, .nav, .k-screen__head, .k-screen__body, .k-sheet__head, .k-sheet__body, .k-sheet__foot, .k-dialog, .k-dialog__body')) {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.className}: ${el.scrollWidth} > ${el.clientWidth}`);
    }
    return out;
  });
  expect(found, `Waagerechter Überlauf: ${where}`).toEqual([]);
}

/**
 * Lässt Spielzeit vergehen (setzt `page.clock.install()` vor dem Laden voraus). Sprünge unter einer Minute holt das Spiel
 * in einem Rutsch nach; längere gelten als Abwesenheit und enden mit einem Bericht.
 */
export async function skip(page: Page, seconds: number): Promise<void> {
  for (let left = seconds; left > 0; left -= 50) await page.clock.fastForward(Math.min(50, left) * 1000);
}

/** Zahl aus einer deutschen Beschriftung: „1.250“ → 1250. */
export const digits = (text: string): number => Number(text.replace(/\./g, '').replace(',', '.'));
