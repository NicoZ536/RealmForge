/** Späte Abläufe: Feldzug, Diplomatie, Weltwunder, Zeitalteraufstieg und Dynastiegründung. */
import { AGES } from '../../src/game/data/ages';
import { WONDER_MAP } from '../../src/game/data/wonders';
import { touch } from '../../src/game/engine/derived';
import { findSpot } from '../../src/game/systems/buildings';
import type { Cost, GameState, ResourceId } from '../../src/game/types';
import { closePanel, digits, expect, gather, nav, panel, skip, startRealm, stock, tab, test } from './support/test';

const fill = (s: GameState, cost: Cost, factor = 1.5): void => {
  for (const [res, amount] of Object.entries(cost) as [ResourceId, number][]) s.resources[res] = Math.max(s.resources[res], Math.ceil(amount * factor));
};

test('Zeitalteraufstieg über Blatt und Dialog @kern', async ({ page }) => {
  const next = AGES[2]!;
  await startRealm(page, {
    age: 1,
    prepare: (s) => {
      s.buildings.find((b) => b.type === 'townhall')!.level = 5;
      s.population.total = 90;
      // Ein hohes Level steigt durch den Aufstieg nicht gleich mit; das Gold daraus verfälschte sonst die Kosten.
      s.level = 20;
      s.xp = 0;
      fill(s, next.cost);
      touch(s);
    },
  });
  await page.getByTestId('age-button').tap();
  const sheet = panel(page, 'Zeitalter');
  const gold = await stock(page, 'gold');
  await sheet.getByRole('button', { name: `Ins ${next.name} aufsteigen` }).tap();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(`Eichenfurt erreicht${next.name}`);
  await expect(dialog).toContainText(next.highlights[0]!);
  expect(await stock(page, 'gold')).toBeLessThanOrEqual(gold - next.cost.gold! * 0.8);
  await page.getByTestId('age-close').tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('age-button')).toBeHidden();
  await page.getByRole('button', { name: /^Königreichslevel/ }).tap();
  await expect(sheet).toContainText(`Eichenfurt · ${next.name}`);
});

test('Feldzug führen und die Beute aus dem Bericht im Lager wiederfinden @kern', async ({ page }) => {
  await page.clock.install();
  await startRealm(page, { age: 3, prepare: (s) => { Object.assign(s.military.troops, { militia: 60, spearman: 60, archer: 60 }); fill(s, { food: 5000 }); } });
  await nav(page, 'map').tap();
  await tab(page, 'Militär').tap();
  await page.getByRole('button', { name: 'Feldzüge' }).tap();
  await page.getByRole('button', { name: /^Räuberlager am Hohlweg/ }).tap();
  const plan = panel(page, 'Räuberlager am Hohlweg');
  await expect(plan).toContainText(/Siegchance/);
  await plan.getByRole('button', { name: /aufbrechen$/ }).tap();
  await expect(plan).toBeHidden();
  const recall = page.getByRole('button', { name: 'Zurückrufen' });
  await expect(recall).toBeVisible();

  const gold = await stock(page, 'gold');
  const report = page.getByRole('dialog');
  for (let i = 0; i < 40 && await report.count() === 0; i++) await skip(page, 20);
  await report.getByRole('button', { name: 'Überspringen' }).tap();
  await expect(report).toContainText('Sieg');
  const loot = digits(await report.getByTitle('Gold', { exact: true }).first().innerText());
  expect(loot).toBeGreaterThan(0);
  expect(await stock(page, 'gold')).toBeGreaterThanOrEqual(gold + loot);
  await report.getByRole('button', { name: 'Weiter' }).tap();
  await expect(report).toBeHidden();
  await expect(recall).toBeHidden();
});

test('Geschenk hebt die Beziehung und ruht bis zur nächsten Gelegenheit', async ({ page }) => {
  await startRealm(page, { age: 4, prepare: (s) => { s.kingdoms.aldermark.relation = 10; } });
  await nav(page, 'map').tap();
  await tab(page, 'Diplomatie').tap();
  await page.getByRole('button', { name: /^Aldermark, / }).tap();
  const court = panel(page, 'Aldermark');
  await court.getByRole('group', { name: 'Ware wählen' }).getByRole('button', { name: /^Gold/ }).tap();
  const gold = await stock(page, 'gold');
  const relation = court.getByRole('meter', { name: 'Beziehung' });
  await expect(relation).toHaveAttribute('aria-valuenow', '10');
  const give = court.getByRole('button', { name: 'Geschenk überreichen' });
  await give.tap();
  await expect(give).toBeDisabled();
  expect(Number(await relation.getAttribute('aria-valuenow'))).toBeGreaterThan(10);
  expect(await stock(page, 'gold')).toBeLessThan(gold);
  await closePanel(page, 'Aldermark');
});

test('Wunderetappe beginnen und vollenden', async ({ page }) => {
  await page.clock.install();
  const [stage] = WONDER_MAP.lighthouse.stages;
  await startRealm(page, {
    age: 5,
    prepare: (s) => {
      const spot = findSpot(s, 'wonder', 20, 20)!;
      s.buildings.push({ ...s.buildings[0]!, uid: s.nextId++, type: 'wonder', level: 1, rot: 0, workers: 0, recipe: null, ...spot });
      fill(s, stage!.cost);
      touch(s);
    },
  });
  await page.getByTestId('wonder-button').tap();
  const sheet = panel(page, 'Weltwunder');
  const stone = await stock(page, 'stone');
  await sheet.getByRole('button', { name: 'Etappe I beginnen' }).tap();
  await expect(sheet.getByRole('button', { name: /^Etappe 1: .*, im Bau/i })).toBeVisible();
  expect(await stock(page, 'stone')).toBeLessThanOrEqual(stone - stage!.cost.stone! * 0.7);

  await page.clock.fastForward('12:00:00');
  await page.getByTestId('offline-close').tap();
  await expect(sheet.getByRole('button', { name: /^Etappe 2: / })).toBeVisible();
  await expect(sheet.getByRole('img', { name: '1 von 5 Etappen' }).first()).toBeVisible();
  await expect(sheet).toContainText('Das wirkt schon jetzt');
});

test('Dynastie gründen, Vermächtnis aufnehmen und im neuen Reich weiterspielen @kern', async ({ page }) => {
  await startRealm(page, { age: 5 });
  // Blick an den Rand des alten Reichs schieben: Das neue muss trotzdem mit dem Rathaus im Bild beginnen.
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(200, 380);
    await page.mouse.down();
    await page.mouse.move(60, 260, { steps: 4 });
    await page.mouse.up();
  }
  await page.getByTestId('prestige-button').tap();
  const sheet = panel(page, 'Dynastie');
  const found = sheet.getByRole('button', { name: /^Neue Dynastie gründen/ });
  await expect(found).toBeDisabled();
  await sheet.getByRole('radio').first().tap();
  await sheet.getByLabel('Name des Reiches').fill('Neuau');
  await found.tap();
  const question = panel(page, 'Neue Dynastie gründen?');
  const [, points = ''] = /mit (\d+) neuen Vermächtnispunkten/.exec(await question.innerText()) ?? [];
  expect(Number(points)).toBeGreaterThan(0);
  await question.getByRole('button', { name: 'Dynastie gründen' }).tap();

  await expect(sheet).toContainText(`${points} Vermächtnispunkte zu vergeben`);
  await sheet.getByRole('button', { name: /^Aufnehmen für 2/ }).tap();
  await expect(sheet).toContainText(`${Number(points) - 2} Vermächtnispunkte zu vergeben`);
  await sheet.getByRole('tab', { name: 'Chronik' }).tap();
  await expect(sheet).toContainText('Neuau · Siedlerzeit, Level 1');
  await closePanel(page, 'Dynastie');

  const wood = await stock(page, 'wood');
  await gather(page, 'wood', 3);
  expect(await stock(page, 'wood')).toBeGreaterThanOrEqual(wood + 3);
  const land = page.getByTestId('kingdom').locator('canvas').first(), { width, height } = (await land.boundingBox())!;
  await land.tap({ position: { x: width * 0.54, y: height * 0.38 } });
  await expect(panel(page, 'Rathaus')).toBeVisible();
});
