/** Jeder Bildschirm: erreichbar, ohne waagerechten Überlauf, mit greifbaren Tasten, nur im Hochformat. */
import type { Locator } from '@playwright/test';
import type { AgeIndex } from '../../src/game/types';
import { AREAS, closePanel, expect, expectNoOverflow, nav, newGame, openMenu, panel, startRealm, tab, test } from './support/test';

for (const age of [0, 3, 6] satisfies AgeIndex[]) {
  test(`alle Bereiche und Reiter im Zeitalter ${age + 1}${age === 3 ? ' @kern' : ''}`, async ({ page }) => {
    if (age === 0) await newGame(page);
    else await startRealm(page, { age });
    await expectNoOverflow(page, 'Königreich');
    for (const area of AREAS) {
      await nav(page, area.id).tap();
      await expect(nav(page, area.id)).toHaveAttribute('aria-current', 'page');
      if (area.title) await expect(page.getByRole('heading', { name: area.title, level: 1 })).toBeVisible();
      for (const name of area.tabs) {
        await tab(page, name).tap();
        await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
        await expectNoOverflow(page, `${area.name} / ${name}`);
      }
    }
  });
}

test('Unterbereiche von Handel und Militär', async ({ page }) => {
  await startRealm(page, { age: 3 });
  await nav(page, 'economy').tap();
  await tab(page, 'Handel').tap();
  for (const name of ['Händler', 'Aufträge', 'Routen', 'Waren']) {
    const segment = page.getByRole('radiogroup', { name: 'Handel' }).getByRole('radio', { name });
    await segment.tap();
    await expect(segment).toBeChecked();
    await expectNoOverflow(page, `Handel / ${name}`);
  }
  await nav(page, 'map').tap();
  await tab(page, 'Militär').tap();
  for (const name of ['Feldzüge', 'Berichte', 'Heer']) {
    const segment = page.getByRole('group', { name: 'Bereich' }).getByRole('button', { name });
    await segment.tap();
    await expect(segment).toHaveAttribute('aria-pressed', 'true');
    await expectNoOverflow(page, `Militär / ${name}`);
  }
});

test('Blätter des Königreichs samt Reitern passen in die Breite @kern', async ({ page }) => {
  await startRealm(page, { age: 6 });
  const sheets = [['build-button', 'Bauen'], ['tools-button', 'Werkzeuge'], ['quest-band', 'Aufgaben'], ['wonder-button', 'Weltwunder'], ['prestige-button', 'Dynastie'], ['log-button', /^Chronik/], ['settings-button', 'Einstellungen'], ['top-gold', 'Gold']] as const;
  for (const [key, title] of sheets) {
    await page.getByTestId(key).tap();
    const sheet = panel(page, title);
    await expect(sheet).toBeVisible();
    await expectNoOverflow(page, String(title));
    const tabs = sheet.locator('.k-tabs').getByRole('tab');
    for (let i = 0; i < await tabs.count(); i++) {
      await tabs.nth(i).tap();
      await expectNoOverflow(page, `${title} / Reiter ${i + 1}`);
    }
    await closePanel(page, title);
  }
});

test('Einzelblätter aus den Bereichen passen in die Breite', async ({ page }) => {
  await startRealm(page, { age: 3 });
  const visit = async (open: Locator, title: string | RegExp) => {
    await open.tap();
    await expect(panel(page, title)).toBeVisible();
    await expectNoOverflow(page, String(title));
    await closePanel(page, title);
  };
  await visit(page.getByRole('button', { name: /^Königreichslevel/ }), 'Zeitalter');
  await nav(page, 'population').tap();
  await visit(page.getByRole('button', { name: /^Zufriedenheit \d+ von 100/ }), /^Zufriedenheit/);
  await nav(page, 'economy').tap();
  await tab(page, 'Handel').tap();
  await visit(page.getByRole('button', { name: /^Stein: Verkauf/ }), 'Stein');
  await nav(page, 'research').tap();
  await visit(page.getByRole('group', { name: /^Forschungsbaum/ }).getByRole('button', { name: /: (Es fehlt|Kann erforscht|Voraussetzung|Zeitalter)/ }).first(), /./);
  await nav(page, 'map').tap();
  await visit(page.getByRole('button', { name: 'Dunkler Wald, gehört zu deinem Reich' }), 'Dunkler Wald');
  await visit(page.getByRole('button', { name: 'Goldene Ebene, entdeckt' }), 'Goldene Ebene');
  await visit(page.getByRole('button', { name: 'Glutwüste, unerforscht' }), 'Glutwüste');
  await visit(page.getByRole('button', { name: 'Aldermark, Nachbarreich' }), 'Aldermark');
});

test('Menü, Spielstände, Einstellungen und Spielhilfe passen in die Breite @kern', async ({ page }) => {
  await openMenu(page);
  await expectNoOverflow(page, 'Hauptmenü');
  await page.getByTestId('new-game').tap();
  await expectNoOverflow(page, 'Neues Reich');
  await closePanel(page, 'Neues Reich');
  await page.getByTestId('open-saves').tap();
  await expectNoOverflow(page, 'Spielstände');
  await closePanel(page, 'Spielstände');
  await page.getByTestId('open-settings').tap();
  await expectNoOverflow(page, 'Einstellungen');
  await page.getByTestId('open-help').tap();
  await expectNoOverflow(page, 'Spielhilfe');
  await closePanel(page, 'Spielhilfe');
});

test('Tasten der Hauptansicht sind groß genug für den Daumen @kern', async ({ page }) => {
  await newGame(page);
  const { width, height } = page.viewportSize()!;
  const keys = [...await page.locator('.nav__item').all(), ...await page.locator('.topbar__cell').all(), ...await page.locator('[data-testid^="gather-"]').all(),
    page.getByTestId('build-button'), page.getByTestId('tools-button'), page.getByTestId('log-button'), page.getByTestId('settings-button'), page.getByTestId('quest-band')];
  expect(keys.length).toBeGreaterThanOrEqual(21);
  for (const key of keys) {
    const box = (await key.boundingBox())!;
    const name = await key.getAttribute('aria-label') ?? await key.innerText();
    expect.soft(Math.min(box.width, box.height), `Größe von „${name}“`).toBeGreaterThanOrEqual(44);
    expect.soft(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 0.5 && box.y + box.height <= height + 0.5, `„${name}“ liegt im Bild`).toBe(true);
  }
});

test('Querformat zeigt nur den Drehhinweis', async ({ page }) => {
  await newGame(page);
  const notice = page.getByRole('alert').filter({ hasText: 'Bitte dreh dein iPhone' });
  await expect(notice).toBeHidden();
  await page.setViewportSize({ width: 852, height: 393 });
  await expect(notice).toBeVisible();
  await expect(notice).toHaveCSS('position', 'fixed');
  await expect(nav(page, 'kingdom')).toBeHidden();
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(notice).toBeHidden();
  await expect(nav(page, 'kingdom')).toBeVisible();
});
