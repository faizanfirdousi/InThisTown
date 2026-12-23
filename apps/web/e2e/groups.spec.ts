import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { enter, fine as fits, part, visit } from './help.ts';

/* A town that has lived for 40 days. The first tests only look, the last one rules. */
test.describe.configure({ mode: 'serial' });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Details' }), fine = async (page: Page) => { for (const width of [1280, 360]) { await page.setViewportSize({ width, height: 800 }); await fits(page); } await page.setViewportSize({ width: 1280, height: 800 }); };

test('groups and businesses can be looked at, and their money is a secret', async ({ page }) => {
  await enter(page); await visit(page, 'People'); await part(page, 'Groups and shops'); await fine(page); const shop = page.locator('.person-card', { hasText: /Sells .* for \d+ coin/ }).first(); await shop.click(); await expect(panel(page)).toContainText('Customers'); await expect(panel(page)).toContainText('You don’t know how much money it has'); await fine(page);
  await page.getByRole('button', { name: 'See everything' }).click(); await expect(panel(page)).toContainText(/Makes|Loses/); await expect(panel(page)).not.toContainText('You don’t know how much'); await panel(page).locator('p .quiet').first().click(); await expect(page.locator('#who')).toBeVisible();
});
test('someone’s goal shows how far they are, and why they changed', async ({ page }) => {
  await enter(page, true); await visit(page, 'People'); const cards = page.locator('.everyone .person-card'), changed = page.locator('summary', { hasText: 'How life changed them' });
  for (let i = 0; ; i++) { expect(i).toBeLessThan(await cards.count()); await cards.nth(i).click(); await page.locator('#who').waitFor(); if (await page.locator('.goal progress').count() && await changed.count()) { await changed.click(); if (await page.locator('.turns li').count()) break; } await page.keyboard.press('Escape'); await expect(panel(page)).toHaveCount(0); }
  await expect(page.locator('.goal')).toContainText(/\d+ of \d+/); await fine(page); await page.locator('.turns .quiet').first().click(); await expect(panel(page)).toContainText('sees life differently now'); await expect(panel(page)).toContainText('Because of this'); await fine(page);
  await page.getByRole('button', { name: 'See everything' }).click(); await expect(panel(page)).toContainText('Nobody has told you about this');
});
test('the town counts how free people are', async ({ page }) => { await enter(page); await visit(page, 'Government'); await part(page, 'How the town is doing'); await expect(page.locator('.stats.free > div')).toHaveCount(8); await expect(page.locator('.stats.free')).toContainText('Goals reached'); await fine(page); });
test('a group asks for a rule, and the ruler can promise it and write it', async ({ page }) => {
  await enter(page); await page.locator('.matter', { hasText: 'asks you for something' }).getByRole('button').click(); await expect(panel(page)).toContainText('shops pay a 10% tax'); await fine(page);
  await panel(page).getByRole('button', { name: 'Say yes' }).click(); await expect(panel(page)).toContainText('Now they wait for the rule'); await panel(page).getByRole('button', { name: 'Write the rule' }).click(); await expect(page.locator('#text')).toHaveValue('Please make a rule that shops pay a 10% tax');
  await page.getByRole('button', { name: 'Next: check it' }).click(); await expect(page.locator('.changes')).toContainText('10%', { timeout: 15_000 }); await page.getByRole('button', { name: 'Tell the town' }).click(); await page.getByRole('button', { name: 'Watch the town' }).click(); await expect(page.locator('.matter', { hasText: 'asks you for something' })).toHaveCount(0);
});
