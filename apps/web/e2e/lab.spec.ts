import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ASSUME, ENGINE_VERSION, encodeWorld, replay } from '@inthistown/engine';
import type { World } from '@inthistown/engine';

const TABS = ['Decide', 'Results', 'Lives', 'Test', 'Ideas'];
const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();
const world: World = { version: ENGINE_VERSION, seed: 42, assume: { ...ASSUME, fatigue: 1.6 }, day: 1200, changes: [{ day: 56, set: { days: 7, rulers: 'appointed' } }, { day: 400, set: { owners: 'state', pay: 'equal', police: 0 } }] };

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', e => problems.push(String(e)));
});
test.afterEach(() => { expect(problems).toEqual([]); });

test('time passes, and a decision changes the town', async ({ page }) => {
  await page.goto('/lab.html');
  const when = page.locator('h1 span'), before = await when.textContent();
  await expect(when).not.toHaveText(before!);
  await page.getByRole('button', { name: /^No weekends/ }).click();
  await expect(page.getByRole('button', { name: /^No weekends/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Working days a week')).toHaveValue('7');
  await page.getByRole('button', { name: 'Fast', exact: true }).click();
  await tab(page, 'Results');
  await expect(page.getByText(/^Compared with the ordinary town/)).toBeVisible({ timeout: 15_000 });
});

test('a slider becomes one decision and works from the keyboard', async ({ page }) => {
  await page.goto('/lab.html'); await page.getByRole('button', { name: 'Pause' }).click();
  const slider = page.getByLabel('Police officers'); await slider.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('10');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('inthistown:town')!).changes);
  expect(saved).toEqual([{ day: expect.any(Number), set: { police: 10 } }]);
});

test('a shared link shows the same history in every browser', async ({ page }) => {
  await page.goto('/lab.html#town=' + encodeWorld(world));
  await expect(page.getByText(/looking at a shared town/)).toBeVisible();
  await expect(page.locator('h1 span')).toHaveText('Bellmere. Year 4, day 121');
  await tab(page, 'Lives');
  const { mine } = replay(world), cell = (name: string) => page.getByRole('row', { name: new RegExp('^' + name) }).getByRole('cell').first();
  await expect(cell('Thefts and frauds')).toHaveText((mine.count.theft + mine.count.fraud).toLocaleString('en'));
  await expect(cell('Assaults')).toHaveText(mine.count.assault.toLocaleString('en'));
  await expect(cell('Crowns taken')).toHaveText(Math.round(mine.count.stolen).toLocaleString('en'));
  await expect(page.locator('.feed > li p').first()).toHaveText(mine.events.at(-1)!.text);
});

test('sharing always gives the ruler a link', async ({ page }) => {
  await page.goto('/lab.html'); await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByText(/Link copied|#town=/)).toBeVisible(); // browsers that refuse clipboard access show the link itself
});

test('visiting a shared town never replaces your own', async ({ page }) => {
  await page.goto('/lab.html'); await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Rule by lottery/ }).click();
  const own = await page.evaluate(() => localStorage.getItem('inthistown:town'));
  for (const seed of [42, 43]) { await page.goto('about:blank'); await page.goto('/lab.html#town=' + encodeWorld({ ...world, seed })); await expect(page.getByText(/looking at a shared town/)).toBeVisible(); }
  await page.getByRole('button', { name: /^No police/ }).click();
  await page.getByRole('button', { name: 'Play' }).click(); await page.waitForTimeout(5500);
  expect(await page.evaluate(() => localStorage.getItem('inthistown:town'))).toBe(own);
  await page.getByRole('button', { name: 'Back to my own town' }).click();
  await expect(page.getByRole('button', { name: /^Rule by lottery/ })).toHaveAttribute('aria-pressed', 'true');
});

test('damaged links and saves are explained, not fatal', async ({ page }) => {
  await page.goto('/lab.html#town=%%%garbage'); await expect(page.getByText('This link is damaged.')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('inthistown:town', '{"version":1}')); await page.getByRole('button', { name: 'Pause' }).click();
  await page.evaluate(() => localStorage.setItem('inthistown:town', '{"version":1}')); await page.reload();
  await expect(page.getByText(/could not be reopened/)).toBeVisible(); await expect(page.locator('h1 span')).toContainText('Bellmere');
});

test('a theory is tested, stressed and remembered', async ({ page }) => {
  await page.goto('/lab.html'); await tab(page, 'Test');
  await page.getByRole('button', { name: 'Run 120 towns' }).click();
  await expect(page.getByText(/^It depends on how much tiredness hurts/)).toBeVisible({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Push every guess' }).click();
  await expect(page.getByRole('rowheader', { name: /How much tiredness hurts/ })).toContainText('Changes the answer', { timeout: 60_000 });
  await page.reload(); await tab(page, 'Test'); await expect(page.getByText(/With no weekends, output per day goes up/)).toBeVisible();
});

test('a test can be cancelled', async ({ page }) => {
  await page.goto('/lab.html'); await tab(page, 'Test'); await page.getByLabel('within').selectOption('5');
  await page.getByRole('button', { name: 'Run 120 towns' }).click(); await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Run 120 towns' })).toBeEnabled();
});

test('a crime can be followed back to what led to it', async ({ page }) => {
  await page.goto('/lab.html#town=' + encodeWorld(world)); await tab(page, 'Lives'); await page.getByRole('button', { name: 'Crime', exact: true }).click();
  await page.getByRole('button', { name: 'What led here?' }).first().click(); await expect(page.locator('.chain li').first()).toBeVisible();
});

test('every tab is accessible and fits the screen', async ({ page }) => {
  await page.goto('/lab.html#town=' + encodeWorld(world));
  for (const name of TABS) {
    await tab(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name + ' is wider than the screen').toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(v => `${name}: ${v.id} ${v.nodes[0]!.target}`)).toEqual([]);
  }
});
