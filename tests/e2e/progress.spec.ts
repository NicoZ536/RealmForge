/** Abläufe in fortgeschrittenen Reichen: Forschung, Markt, Karte, Ereignisse, Abwesenheit, Dialoge. */
import { xpForNext } from '../../src/game/systems/progression';
import { closePanel, digits, expect, nav, newGame, panel, skip, startRealm, stock, tab, test } from './support/test';

test('Forschung starten und abschließen', async ({ page }) => {
  await page.clock.install();
  await startRealm(page, { age: 1, prepare: (s) => { s.research.done = s.research.done.filter((id) => id !== 'saw_blades'); } });
  await nav(page, 'research').tap();
  await page.getByRole('tab', { name: /^Handwerk:/ }).tap();
  await page.getByRole('button', { name: 'Geschränkte Sägen: Kann erforscht werden' }).tap();
  const gold = await stock(page, 'gold');
  await panel(page, 'Geschränkte Sägen').getByRole('button', { name: 'Erforschen' }).tap();
  await expect(panel(page, 'Geschränkte Sägen')).toBeHidden();
  expect(await stock(page, 'gold')).toBeLessThan(gold);
  const running = page.getByRole('button', { name: /^Geschränkte Sägen ansehen, noch/ });
  await expect(running).toBeVisible();
  await skip(page, 360);
  await expect(running).toBeHidden();
  await expect(page.getByText('Die Gelehrten haben Muße')).toBeVisible();
});

test('Waren auf dem Markt verkaufen', async ({ page }) => {
  await startRealm(page, { age: 1 });
  await nav(page, 'economy').tap();
  await tab(page, 'Handel').tap();
  await page.getByRole('button', { name: /^Holz: Verkauf/ }).tap();
  const sheet = panel(page, 'Holz');
  await sheet.getByRole('button', { name: '50 %' }).tap();
  const sell = sheet.getByRole('button', { name: /verkaufen für/ });
  const [, amount = '', price = ''] = /([\d.,]+) verkaufen für ([\d.,]+) Gold/.exec(await sell.innerText()) ?? [];
  const wood = await stock(page, 'wood'), gold = await stock(page, 'gold');
  await sell.tap();
  await expect.poll(() => stock(page, 'gold')).toBeGreaterThanOrEqual(gold + Math.floor(digits(price) * 0.95));
  expect(await stock(page, 'wood')).toBeLessThanOrEqual(wood - digits(amount) * 0.9);
});

test('Region erkunden, bis sie entdeckt ist', async ({ page }) => {
  await page.clock.install();
  await startRealm(page, { age: 3 });
  await nav(page, 'map').tap();
  await page.getByRole('button', { name: 'Bernsteinküste, kann erkundet werden' }).tap();
  const sheet = panel(page, 'Bernsteinküste');
  await sheet.getByRole('button', { name: 'Kundschafter entsenden' }).tap();
  await expect(sheet).toContainText('Kundschafter unterwegs');
  await closePanel(page, 'Bernsteinküste');
  await expect(page.getByRole('button', { name: 'Bernsteinküste, wird erkundet' })).toBeVisible();

  await page.clock.fastForward('03:00:00');
  await expect(panel(page, /^Willkommen zurück/)).toBeVisible();
  await page.getByTestId('offline-close').tap();
  await expect(page.getByRole('button', { name: 'Bernsteinküste, entdeckt' })).toBeVisible();
});

test('Ereignis verschieben, wieder aufrufen und entscheiden @kern', async ({ page }) => {
  await startRealm(page, { age: 2, prepare: (s) => { s.events.nextIn = 2; } });
  const dialog = page.getByRole('dialog');
  const later = dialog.getByRole('button', { name: /^Später/ });
  await expect(later).toBeVisible();
  const title = await dialog.getByRole('heading', { level: 2 }).innerText();
  await later.tap();
  await expect(dialog).toBeHidden();

  await page.getByTestId('event-chip').tap();
  await expect(panel(page, title)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Wähle zuerst' })).toBeDisabled();
  await dialog.locator('[role=radio][data-blocked=false]').first().tap();
  await dialog.getByRole('button', { name: 'So sei es' }).tap();
  await expect(dialog.getByRole('heading', { name: 'Folgen' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Weiter' }).tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('event-chip')).toBeHidden();
});

test('Rückkehr nach Abwesenheit zeigt den Bericht @kern', async ({ page }) => {
  await page.clock.install();
  await startRealm(page, { age: 1 });
  const gold = await stock(page, 'gold');
  // Seite verlassen: das Spiel sichert beim Weggehen von selbst.
  await page.goto('about:blank');
  await page.clock.fastForward('02:00:00');
  await page.goto('./');
  await page.getByTestId('continue').tap();
  const report = panel(page, 'Willkommen zurück, Mira');
  await expect(report).toContainText(/Du warst 2 h.* fort/);
  await expect(report).toContainText('Eingelagert');
  await page.getByTestId('offline-close').tap();
  await expect(report).toBeHidden();
  expect(await stock(page, 'gold')).toBeGreaterThan(gold);
});

test('Rückkehr aus dem Hintergrund holt die Zeit nach', async ({ page }) => {
  await page.clock.install();
  await startRealm(page, { age: 1 });
  const show = (state: 'hidden' | 'visible') => page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  await show('hidden');
  await page.clock.fastForward('00:10:00');
  await expect(panel(page, /^Willkommen zurück/)).toBeHidden();
  await show('visible');
  await expect(panel(page, /^Willkommen zurück/)).toContainText(/Du warst 10(:\d\d)? min fort/);
  await page.getByTestId('offline-close').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
});

test('sehr lange Abwesenheit wird gedeckelt und erklärt', async ({ page }) => {
  await startRealm(page, { age: 0, awaySeconds: 20 * 3600 });
  await expect(panel(page, /^Willkommen zurück/)).toContainText('Mehr als 8 h schafft es ohne dich nicht.');
  await page.getByTestId('offline-close').tap();
  await expect(panel(page, /^Willkommen zurück/)).toBeHidden();
});

test('Belohnungen sammeln führt zum Levelaufstieg, dessen Dialog sich schließen lässt', async ({ page }) => {
  await startRealm(page, { age: 2, prepare: (s) => { s.xp = xpForNext(s.level) - 1; } });
  await page.getByTestId('quest-band').tap();
  const book = panel(page, 'Aufgaben');
  await book.getByRole('button', { name: /^Alles einsammeln/ }).tap();
  const level = panel(page, /^Königreichslevel/);
  await expect(level).toBeVisible();
  await page.getByTestId('level-close').tap();
  await expect(level).toBeHidden();
  await closePanel(page, 'Aufgaben');
});

test('Blätter schließen über Knopf, Hintergrund und Wischgeste @kern', async ({ page }) => {
  await newGame(page);
  const sheet = panel(page, 'Bauen'), open = page.getByTestId('build-button');
  await open.tap();
  await closePanel(page, 'Bauen');

  await open.tap();
  await expect(sheet).toBeVisible();
  await page.touchscreen.tap(20, 20);
  await expect(sheet).toBeHidden();

  await open.tap();
  // Erst messen, wenn das Blatt eingefahren ist.
  await sheet.getByRole('button', { name: 'Schließen' }).tap({ trial: true });
  const head = (await sheet.boundingBox())!;
  await page.mouse.move(head.x + 120, head.y + 12);
  await page.mouse.down();
  await page.mouse.move(head.x + 120, head.y + 160, { steps: 5 });
  await page.mouse.up();
  await expect(sheet).toBeHidden();

  await nav(page, 'economy').tap();
  await expect(page.getByRole('heading', { name: 'Wirtschaft', level: 1 })).toBeVisible();
});
