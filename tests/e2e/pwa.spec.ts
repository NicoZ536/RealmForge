/** Installierte App: Der Service Worker liefert das Spiel auch ohne Netz. */
import { expect, nav, newGame, stock, test } from './support/test';

test.use({ serviceWorkers: 'allow' });

test('Spiel startet offline und behält den Spielstand', async ({ page, context }) => {
  await newGame(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.getByTestId('gather-wood').tap();
  const wood = await stock(page, 'wood');
  await page.getByTestId('settings-button').tap();
  await page.getByTestId('exit-to-menu').tap();
  await expect(page.getByTestId('continue')).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await page.getByTestId('continue').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  expect(await stock(page, 'wood')).toBe(wood);
});

test('Manifest passt zum Unterpfad und verlangt Hochformat', async ({ page, request, baseURL }) => {
  await page.goto('./');
  const link = await page.locator('link[rel="manifest"]').getAttribute('href');
  const url = new URL(link!, baseURL);
  const manifest = await (await request.get(url.href)).json() as { orientation: string; start_url: string; icons: { src: string }[] };
  expect(manifest.orientation).toBe('portrait');
  expect(new URL(manifest.start_url, url).pathname).toBe('/RealmForge/');
  for (const icon of manifest.icons) expect((await request.get(new URL(icon.src, url).href)).ok(), icon.src).toBe(true);
});
