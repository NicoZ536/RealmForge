/** Spielstart, Sichern, Aus- und Einspielen, Löschen. */
import { readFile } from 'node:fs/promises';
import { closePanel, expect, gather, importText, nav, newGame, openMenu, panel, startRealm, stock, test } from './support/test';

test('neues Spiel verlangt Namen und beginnt im Dorf @kern', async ({ page }) => {
  await openMenu(page);
  await expect(page.getByTestId('continue')).toBeHidden();
  await page.getByTestId('new-game').tap();
  const start = page.getByTestId('start-game');
  await page.getByTestId('kingdom-name').fill('  ');
  await expect(start).toBeDisabled();
  await expect(page.getByText('Dein Reich braucht einen Namen')).toBeVisible();
  await page.getByTestId('kingdom-name').fill('Eichenfurt');
  await page.getByTestId('ruler-name').fill('Mira');
  await start.tap();

  await expect(nav(page, 'kingdom')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('quest-band')).toContainText('Das erste Feuer');
  expect(await stock(page, 'wood')).toBe(25);
  await page.getByTestId('log-button').tap();
  await expect(panel(page, 'Chronik von Eichenfurt')).toContainText('Regiert von Mira');
});

test('gesichertes Reich lässt sich nach dem Neuladen fortsetzen @kern', async ({ page }) => {
  await newGame(page);
  await gather(page, 'wood', 7);
  expect(await stock(page, 'wood')).toBeGreaterThanOrEqual(32);
  const wood = await stock(page, 'wood');
  await page.getByTestId('settings-button').tap();
  await page.getByTestId('settings-save').tap();
  await expect(page.getByText('Dein Reich ist gesichert')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('continue')).toContainText('Eichenfurt');
  await page.getByTestId('continue').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
  expect(await stock(page, 'wood')).toBe(wood);
});

test('Rückkehr ins Hauptmenü sichert ohne Nachfrage', async ({ page }) => {
  await newGame(page);
  await gather(page, 'stone', 5);
  const stone = await stock(page, 'stone');
  await page.getByTestId('settings-button').tap();
  await page.getByTestId('exit-to-menu').tap();
  await page.getByTestId('continue').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
  expect(await stock(page, 'stone')).toBe(stone);
});

test('Export als Datei und Einspielen auf einen anderen Platz', async ({ page }) => {
  await newGame(page);
  await gather(page, 'gold', 6);
  const gold = await stock(page, 'gold');
  await page.getByTestId('settings-button').tap();
  await panel(page, 'Einstellungen').getByRole('button', { name: 'Spielstände' }).tap();
  await page.getByTestId('export-1').tap();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-share').tap()]);
  expect(download.suggestedFilename()).toMatch(/^realmforge-eichenfurt-\d{4}-\d\d-\d\d\.txt$/);
  const path = await download.path();
  expect(await readFile(path, 'utf8')).toMatch(/^RF1\./);

  await page.getByTestId('open-import').tap();
  await page.getByTestId('import-file').setInputFiles(path);
  await expect(page.getByTestId('import-preview')).toContainText('Regiert von Mira');
  await page.getByTestId('pick-3').tap();
  await page.getByTestId('import-apply').tap();
  await page.getByTestId('load-3').tap();
  await panel(page, '„Eichenfurt“ laden?').getByRole('button', { name: 'Laden' }).tap();
  await expect(panel(page, 'Spielstände')).toBeHidden();
  await expect(nav(page, 'kingdom')).toBeVisible();
  expect(await stock(page, 'gold')).toBeGreaterThanOrEqual(gold);
});

test('beschädigter Text wird erklärt und verändert nichts', async ({ page }) => {
  await openMenu(page);
  await page.getByTestId('open-saves').tap();
  await page.getByTestId('open-import').tap();
  await page.getByTestId('import-text').fill('RF1.H4sIAAAA.kaputt');
  await page.getByTestId('import-check').tap();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Der Spielstand ist unvollständig oder wurde verändert.');
  await expect(page.getByTestId('import-preview')).toBeHidden();
  await closePanel(page, 'Spielstand einspielen');
  await expect(page.getByTestId('continue')).toBeHidden();
});

test('eingespieltes Reich überschreibt einen Platz nur nach Rückfrage', async ({ page }) => {
  const { realmText } = await import('./support/realm');
  await openMenu(page);
  await importText(page, await realmText({ age: 0, name: 'Altenau' }));
  await page.getByTestId('open-import').tap();
  await page.getByTestId('import-text').fill(await realmText({ age: 1, name: 'Neuenburg' }));
  await page.getByTestId('import-check').tap();
  await page.getByTestId('pick-1').tap();
  await page.getByTestId('import-apply').tap();
  const ask = panel(page, 'Platz 1 überschreiben?');
  await expect(ask).toContainText('Altenau');
  await ask.getByRole('button', { name: 'Überschreiben' }).tap();
  await expect(page.getByTestId('slot-1')).toContainText('Neuenburg');
  await page.getByTestId('backups-1').tap();
  await expect(panel(page, 'Spielstände')).toContainText('Vor dem Einspielen');
});

test('Löschen eines Platzes fragt nach und gibt ihn frei', async ({ page }) => {
  await startRealm(page, { age: 0, name: 'Altenau' });
  await page.reload();
  await page.getByTestId('open-saves').tap();
  await page.getByTestId('delete-1').tap();
  const ask = panel(page, '„Altenau“ löschen?');
  await ask.getByRole('button', { name: 'Abbrechen' }).tap();
  await expect(ask).toBeHidden();
  await expect(page.getByTestId('slot-1')).toBeVisible();

  await page.getByTestId('delete-1').tap();
  await ask.getByRole('button', { name: 'Endgültig löschen' }).tap();
  await expect(page.getByText('Platz 1 ist wieder frei')).toBeVisible();
  await expect(page.getByTestId('slot-1')).toBeHidden();
  await closePanel(page, 'Spielstände');
  await expect(page.getByTestId('continue')).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await expect(page.getByTestId('continue')).toBeHidden();
});
