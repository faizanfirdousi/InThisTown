import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/* One shared town on one server, as on the real site, so these tests only ever add to it. */
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click(), rule = (page: Page) => page.getByLabel('Make a rule', { exact: true }).and(page.locator('textarea'));
test('a rule starts spreading at once, and people can be read', async ({ page }, info) => {
  await page.goto('/'); await expect(page.getByText('aren’t AI')).toBeVisible();
  const text = `Nobody may whistle after dark (${info.project.name})`; await rule(page).fill(text); await page.getByRole('button', { name: 'Announce it' }).click();
  await expect(rule(page)).toHaveValue(''); await tab(page, 'Rules'); const law = page.locator('.law', { hasText: text }); await expect(law).toContainText('told by your office'); await expect(law).toContainText(/heard (the speech|it from someone)/, { timeout: 10_000 }); // which comes first is up to the town
  await tab(page, 'Paper'); await expect(page.locator('.edition').first()).toBeVisible();
  await tab(page, 'Live'); await expect(page.locator('.voice').first()).toBeVisible(); await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.locator('.voice .quiet').first().click(); await expect(page.locator('#who')).toContainText('Every rule they remember');
});
test('a rule says what it changes, and removing it puts that back', async ({ page }, info) => {
  await page.route('**/api/announce', async r => { await new Promise(f => setTimeout(f, 800)); await r.continue(); }); // a slow server must not pull anyone back to another tab
  await page.goto('/'); const text = `The tavern is closed (${info.project.name})`; await rule(page).fill(text); await page.getByRole('button', { name: 'Announce it' }).click(); await tab(page, 'Rules');
  const law = page.locator('.law', { hasText: text }); await expect(law).toContainText('The tavern is closed', { timeout: 10_000 }); await expect(law.locator('.changes li')).toHaveText('The tavern is closed', { timeout: 10_000 });
  await law.getByRole('button', { name: 'Remove this rule' }).click(); await expect(law).toContainText('removed on day'); await expect(law.getByRole('button', { name: 'Remove this rule' })).toHaveCount(0);
  await tab(page, 'Numbers'); await expect(page.locator('.trend')).toHaveCount(16); await expect(page.getByRole('rowheader', { name: 'River Way' }).first()).toBeVisible();
});
test('what you are writing is still there after changing tabs and after a reload', async ({ page }) => {
  await page.goto('/'); await rule(page).fill('Half a though'); for (const t of ['People', 'Paper', 'Rules', 'Live']) { await tab(page, t); await expect(rule(page)).toHaveValue('Half a though'); }
  await page.reload(); await expect(rule(page)).toHaveValue('Half a though');
});
test('every tab is accessible and fits the screen', async ({ page }) => {
  await page.goto('/');
  for (const scheme of ['light', 'dark'] as const) { await page.emulateMedia({ colorScheme: scheme }); for (const t of ['Live', 'Rules', 'Numbers', 'Paper', 'People']) {
    await tab(page, t); if (t === 'People') { await page.locator('.folk button').first().click(); await expect(page.locator('#who')).toBeVisible(); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id + ': ' + v.nodes[0]?.html)).toEqual([]); } }
});
