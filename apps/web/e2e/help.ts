import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export const visit = (page: Page, name: string) => page.getByRole('navigation', { name: 'Places' }).getByRole('button', { name }).click();
export const part = (page: Page, name: string) => page.locator('.parts-nav').getByRole('button', { name, exact: true }).click();
/** Opens the town as someone who has seen the hints. */
export async function enter(page: Page, all = false): Promise<void> { await page.addInitScript(a => { localStorage.setItem('inthistown-hints', '1'); if (a && !localStorage.getItem('inthistown-see-everything')) localStorage.setItem('inthistown-see-everything', '1'); }, all); await page.goto('/'); await expect(page.locator('.map .spot').first()).toBeVisible(); }
export async function decree(page: Page, text: string): Promise<void> {
  await visit(page, 'Rules'); await page.getByRole('button', { name: 'Write a rule' }).click(); await page.locator('#text').fill(text); await page.getByRole('button', { name: 'Next: check it' }).click();
  await expect(page.getByText('Who must say yes')).toBeVisible({ timeout: 15_000 }); await page.getByRole('button', { name: 'Tell the town' }).click(); await expect(page.getByRole('heading', { name: 'The town is being told' })).toBeVisible(); await page.getByRole('button', { name: 'Watch the town' }).click();
}
/** Nothing sticks out of the screen, and nothing breaks an accessibility rule. */
export async function fine(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the town goes on living, and a card that is still fading in has no fair contrast
  expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('main, .home, .needs, .panel-body')].map(e => e.scrollWidth - e.clientWidth)))).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => [...document.querySelectorAll('.top button')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))).toEqual([]); // no button cuts off its own words
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id + ': ' + v.nodes[0]?.html)).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}
