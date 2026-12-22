import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { decree, enter, fine as fits, part, visit } from './help.ts';

/* These change who rules and which town is open, so they have a server of their own and run one after another. */
test.describe.configure({ mode: 'serial' });
const group = (page: Page, title: string) => page.locator('.forms details', { hasText: title });
const fine = async (page: Page) => { for (const width of [1280, 360]) { await page.setViewportSize({ width, height: 800 }); await fits(page); } await page.setViewportSize({ width: 1280, height: 800 }); };

test('a change of government is kept while choosing, announced, and can be taken back', async ({ page }) => {
  await enter(page); await visit(page, 'Government'); await group(page, 'Who controls the court').click(); await page.getByRole('radio', { name: 'You do' }).first().check(); await expect(page.locator('.reform')).toContainText('The ruler decides about arrests');
  await visit(page, 'People'); await visit(page, 'Government'); await expect(page.locator('.reform')).toContainText('The ruler decides about arrests'); await fine(page);
  await page.getByRole('button', { name: 'Make this change' }).click(); await expect(page.locator('.reform')).toHaveCount(0); await expect(group(page, 'Who controls the court')).toContainText('You do');
  const judge = page.locator('.offices li', { hasText: 'Judge:' }); await judge.getByRole('button', { name: 'Replace' }).click(); const pick = judge.getByRole('combobox'), id = await pick.locator('option').nth(3).getAttribute('value'), name = (await pick.locator('option').nth(3).innerText()).split(',')[0]!; await pick.selectOption(id); await judge.getByRole('button', { name: 'Choose', exact: true }).click(); await expect(page.locator('.offices')).toContainText(`Judge: ${name}`);
  await visit(page, 'Rules'); await page.locator('.law', { hasText: 'without trials' }).getByRole('button', { name: 'Remove this rule' }).click(); await visit(page, 'Government'); await expect(group(page, 'Who controls the court')).toContainText('A free judge');
});
test('a copy goes back in time, lives differently, and both can be compared', async ({ page }) => {
  await enter(page); await decree(page, 'The pub is closed'); await expect(page.locator('.time')).toContainText('Day 2', { timeout: 60_000 });
  await visit(page, 'News'); await part(page, 'Try another way'); await page.getByLabel('Go back to').selectOption({ label: await page.locator('#when option', { hasText: 'pub' }).innerText() }); await page.getByLabel('Name of the copy').fill('Open pub'); await page.getByRole('button', { name: 'Make the copy and open it' }).click();
  await expect(page.locator('.which')).toHaveText('Open pub'); await expect(page.getByRole('button', { name: 'Play' })).toBeVisible(); await expect(page.locator('.compare')).toContainText('Nothing to compare yet');
  await page.getByRole('button', { name: 'Move this town to the same day' }).click(); await expect(page.locator('.compare')).toContainText('“The pub is closed”', { timeout: 60_000 }); await expect(page.locator('.compare table')).toContainText('Savings');
  await expect(page.getByText('Both towns are now at the same time')).toBeVisible({ timeout: 60_000 }); await page.getByLabel('Find someone in both towns').fill('a'); await page.locator('.compare .feed .quiet').first().click(); await expect(page.locator('.compare .feed .two h4')).toHaveCount(2); await fine(page);
  await page.getByRole('button', { name: 'Open this town' }).first().click(); await expect(page.locator('.which')).toHaveText('Bellmere'); await visit(page, 'Rules'); await expect(page.locator('.law', { hasText: 'The pub is closed' })).toBeVisible();
});
test('a council votes first, and the ruler can overrule it', async ({ page }) => {
  await enter(page); await visit(page, 'Government'); await group(page, 'Who makes the rules').click(); await page.getByRole('radio', { name: 'A council you appoint' }).check(); await page.getByRole('button', { name: 'Make this change' }).click(); await expect(page.locator('.offices li', { hasText: 'Council member:' })).toHaveCount(3);
  await expect(async () => { // the scripted council votes at random, so ask until it blocks something
    await decree(page, `Shops must close at noon ${Date.now()}`); await visit(page, 'Government'); await expect(page.getByText('The council is voting', { exact: true })).toHaveCount(0, { timeout: 8000 }); await expect(page.getByRole('button', { name: 'Do it anyway' }).first()).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 90_000 });
  await fine(page); const n = await page.getByRole('button', { name: 'Do it anyway' }).count(); await page.getByRole('button', { name: 'Do it anyway' }).first().click(); await expect(page.getByRole('button', { name: 'Do it anyway' })).toHaveCount(n - 1);
});
test('days can be fast forwarded, and the town can be reset and opened again', async ({ page }) => {
  await enter(page); const day = async () => Number(/Day (\d+)/.exec(await page.locator('.time').innerText())![1]); await page.getByRole('button', { name: 'Fast forward' }).click(); await fine(page); const before = await day();
  await page.getByRole('button', { name: '5 days' }).click(); await expect(page.getByText('Fast forward is done')).toBeVisible({ timeout: 40_000 }); expect(await day()).toBeGreaterThanOrEqual(before + 5); await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click(); await fine(page); await page.getByRole('button', { name: 'No, keep my town' }).click(); await expect(page.locator('.drawer')).toHaveCount(0); await page.getByRole('button', { name: 'Reset' }).click(); await page.getByRole('button', { name: 'Yes, start again' }).click(); await expect(page.locator('.time')).toContainText('Day 1,'); await expect(page.locator('.which')).toHaveText('New town');
  await visit(page, 'News'); await part(page, 'Try another way'); await page.locator('.places li', { hasText: /^Bellmere/ }).getByRole('button', { name: 'Open this town' }).click(); await expect(page.locator('.which')).toHaveText('Bellmere'); expect(await day()).toBeGreaterThanOrEqual(before + 5);
});
