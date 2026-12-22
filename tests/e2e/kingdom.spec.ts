/** Erste Schritte im Dorf: sammeln, Aufgabe, bauen, Gebäude führen. */
import { closePanel, digits, expect, gather, nav, newGame, panel, skip, startRealm, stock, tab, test } from './support/test';

test('Sammeln per Tap erhöht den Bestand sofort @kern', async ({ page }) => {
  await newGame(page);
  for (const [key, res] of [['wood', 'wood'], ['stone', 'stone'], ['gold', 'gold']] as const) {
    const before = await stock(page, res);
    await gather(page, key, 3);
    await expect.poll(() => stock(page, res)).toBeGreaterThanOrEqual(before + 3);
  }
});

test('Kopfleiste öffnet die Einzelheiten jeder Ware @kern', async ({ page }) => {
  await newGame(page);
  for (const [res, name] of [['gold', 'Gold'], ['wood', 'Holz'], ['stone', 'Stein'], ['food', 'Nahrung']] as const) {
    await page.getByTestId(`top-${res}`).tap();
    await expect(panel(page, name)).toContainText('Woher es kommt');
    await closePanel(page, name);
  }
  await page.getByRole('button', { name: /^Königreichslevel/ }).tap();
  await closePanel(page, 'Zeitalter');
  await page.getByRole('button', { name: /^Bewohner: 3 von/ }).tap();
  await expect(page.getByRole('heading', { name: 'Volk', level: 1 })).toBeVisible();
});

test('erste Hauptaufgabe erfüllen und Belohnung abholen', async ({ page }) => {
  await newGame(page);
  const claim = page.getByTestId('quest-claim');
  await gather(page, 'wood', 5);
  await expect(page.getByTestId('quest-band')).toContainText('/20');
  await expect(claim).toBeHidden();
  // Glückstreffer zählen mehrfach, deshalb bis zum Erfolg statt mit fester Zahl.
  while (!(await claim.isVisible())) await gather(page, 'wood', 1);
  const wood = await stock(page, 'wood');
  await claim.tap();
  await expect.poll(() => stock(page, 'wood')).toBeGreaterThanOrEqual(wood + 20);
  await expect(page.getByTestId('quest-band')).toContainText('Hilfe mit der Axt');
  await page.getByTestId('quest-band').tap();
  await expect(page.getByTestId('main-quest')).toContainText('Hauptaufgabe 2 von');
});

test('Gebäude platzieren, fertigstellen und besetzen @kern', async ({ page }) => {
  await page.clock.install();
  await newGame(page);
  await gather(page, 'wood', 40);
  const wood = await stock(page, 'wood');
  await page.getByTestId('build-button').tap();
  await panel(page, 'Bauen').getByRole('tab', { name: 'Rohstoffe' }).tap();
  await page.getByTestId('build-lumberjack').tap();

  // Abbrechen kostet nichts und bringt die Navigation zurück.
  await expect(nav(page, 'kingdom')).toBeHidden();
  await page.getByTestId('place-cancel').tap();
  await expect(nav(page, 'kingdom')).toBeVisible();
  expect(await stock(page, 'wood')).toBe(wood);

  await page.getByTestId('build-button').tap();
  await panel(page, 'Bauen').getByRole('tab', { name: 'Rohstoffe' }).tap();
  await page.getByTestId('build-lumberjack').tap();
  await page.getByTestId('place-rotate').tap();
  await page.getByTestId('place-confirm').tap();
  await expect(page.getByTestId('placement')).toBeHidden();
  // 55 Holz kostet das Lager; jeder dafür gefällte Baum bringt 6 zurück.
  const paid = wood - await stock(page, 'wood');
  expect(paid).toBeGreaterThan(0);
  expect((55 - paid) % 6, `${paid} Holz bezahlt`).toBe(0);

  const site = page.getByTestId('site-chip');
  await expect(site).toHaveAccessibleName(/^Holzfällerlager, noch/);
  await skip(page, 15);
  await expect(site).toBeHidden();

  await nav(page, 'population').tap();
  await tab(page, 'Arbeiter').tap();
  await page.getByRole('button', { name: 'Holzfällerlager, Stufe 1 öffnen' }).tap();
  const sheet = panel(page, 'Holzfällerlager');
  // Freie Bewohner ziehen beim Richtfest von selbst ein; hier wird der Betrieb einmal geräumt und neu besetzt.
  const staff = sheet.getByRole('group', { name: 'Holzfäller' });
  await expect(staff).toContainText('2/2');
  for (const left of [1, 0]) {
    await staff.getByRole('button', { name: /weniger/ }).tap();
    await expect(staff).toContainText(`${left}/2`);
  }
  await expect(sheet).toContainText('Keine Arbeiter');
  await sheet.getByTestId('fill').tap();
  await expect(staff).toContainText('2/2');
  await expect(sheet).toContainText('In Betrieb');
  const before = await stock(page, 'wood');
  await skip(page, 50);
  expect(await stock(page, 'wood')).toBeGreaterThan(before);
});

test('Antippen des Rathauses öffnet sein Blatt', async ({ page }) => {
  await newGame(page);
  const box = (await page.locator('canvas').boundingBox())!;
  const band = (await page.getByTestId('quest-band').boundingBox())!;
  const dock = (await page.getByTestId('build-button').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, (band.y + band.height + dock.y) / 2);
  await expect(panel(page, 'Rathaus')).toBeVisible();
});

test('Gebäudeblatt: Arbeiter ändern und ausbauen', async ({ page }) => {
  await page.clock.install();
  await startRealm(page, { age: 1 });
  await nav(page, 'population').tap();
  await tab(page, 'Arbeiter').tap();
  await page.getByRole('radio', { name: 'Gebäude' }).tap();
  await page.getByRole('button', { name: /^Rohstoffe/ }).tap();
  await page.getByRole('button', { name: 'Holzfällerlager, Stufe 3 öffnen' }).tap();
  const sheet = panel(page, 'Holzfällerlager');
  const staff = sheet.getByRole('group', { name: 'Holzfäller' });
  const [, now = '', all = ''] = /(\d+)\/(\d+)/.exec(await staff.innerText()) ?? [];
  expect(digits(now)).toBeGreaterThan(0);
  await staff.getByRole('button', { name: /weniger/ }).tap();
  await expect(staff).toContainText(`${digits(now) - 1}/${all}`);
  await sheet.getByTestId('fill').tap();
  await expect(staff).toContainText(`${all}/${all}`);

  await sheet.getByTestId('upgrade').tap();
  await expect(sheet.getByRole('progressbar').first()).toBeVisible();
  await expect(sheet.getByTestId('help')).toBeVisible();
  await skip(page, 100);
  await expect(sheet).toContainText('Stufe 4 von');
});

test('auf kurzen Bildschirmen verdeckt der Bauknopf keinen Knopf der rechten Leiste', async ({ page }) => {
  // iPhone SE in Safari mit beiden Leisten; im letzten Zeitalter stehen Wunder und Dynastie über Chronik und Einstellungen.
  await page.setViewportSize({ width: 375, height: 548 });
  await startRealm(page, { age: 6 });
  for (const id of ['wonder-button', 'prestige-button', 'log-button', 'settings-button']) await page.getByTestId(id).tap({ trial: true });
  await page.getByTestId('settings-button').tap();
  await expect(panel(page, 'Einstellungen')).toBeVisible();
});

test('Karte lässt sich auch von einem Schild aus scrollen', async ({ page }) => {
  await startRealm(page, { age: 1 });
  await nav(page, 'map').tap();
  // WebKit schneidet die touch-action-Schlüsselwörter: pan-y (Karte) und manipulation (Knopf) ergäben „none“.
  await expect(page.getByRole('button', { name: 'Grünes Tal, deine Heimat' })).toHaveCSS('touch-action', 'pan-y');
});
