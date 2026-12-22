/** Der Gerätespeicher unter erschwerten Bedingungen: Neuladen mittendrin, geräumte Daten, hängendes IndexedDB. */
import { expect, gather, nav, newGame, openMenu, panel, startRealm, stock, test } from './support/test';

test('Neuladen ohne vorheriges Speichern verliert nichts @kern', async ({ page }) => {
  await newGame(page);
  await expect(page.getByTestId('settings-button')).toBeVisible();
  // Die erste Sicherung kurz nach dem Start abwarten; die nächste käme erst nach 20 Sekunden.
  await page.waitForTimeout(2500);
  await gather(page, 'wood', 7);
  const wood = await stock(page, 'wood');
  await page.reload();
  await page.getByTestId('continue').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
  expect(await stock(page, 'wood')).toBeGreaterThanOrEqual(wood);
});

test('Einstellungen überstehen sofortiges Neuladen', async ({ page }) => {
  await openMenu(page);
  await page.getByTestId('open-settings').tap();
  const sound = page.getByTestId('sound-toggle').getByRole('switch');
  await sound.tap();
  await expect(sound).toHaveAttribute('aria-checked', 'false');
  await page.reload();
  await page.getByTestId('open-settings').tap();
  await expect(sound).toHaveAttribute('aria-checked', 'false');
});

test('im Spiel geräumte Websitedaten kosten das laufende Reich nicht', async ({ page }) => {
  await newGame(page);
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('realmforge');
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(new Error('nicht gelöscht')));
  }));
  await page.getByTestId('settings-button').tap();
  await page.getByTestId('settings-save').tap();
  await expect(page.getByText('Dein Reich ist gesichert')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('continue')).toContainText('Eichenfurt');
});

test('hängender Speicher wird erklärt und lässt sich erneut ansprechen @kern', async ({ page }) => {
  await startRealm(page, { age: 1, name: 'Altenau' });
  // So hängt Safari gelegentlich: Die ersten Anfragen nach dem Laden bleiben ohne Antwort.
  await page.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    let left = 2;
    IDBFactory.prototype.open = function (...args) {
      return left-- > 0 ? new EventTarget() as IDBOpenDBRequest : open.apply(this, args);
    };
  });
  await page.reload();
  const stuck = panel(page, 'Speicher antwortet nicht');
  await expect(stuck).toContainText('Deine Reiche sind nicht gelöscht', { timeout: 15_000 });
  await page.getByTestId('retry-storage').tap();
  await expect(stuck).toBeHidden();
  await expect(page.getByTestId('continue')).toContainText('Altenau');
});
