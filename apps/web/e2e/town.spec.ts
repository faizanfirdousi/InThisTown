import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { decree, enter, fine, part, visit } from './help.ts';

/* One shared town on one server, as on the real site, so these tests only ever add to it. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Details' });

test('a first visit gets three hints, once', async ({ page }) => {
  await page.goto('/'); const hint = page.getByRole('complementary', { name: 'A short introduction' }); await expect(hint).toContainText('This is Bellmere'); await fine(page);
  await hint.getByRole('button', { name: 'Next' }).click(); await expect(hint).toContainText('2 of 3'); await hint.getByRole('button', { name: 'Next' }).click(); await hint.getByRole('button', { name: 'Start' }).click(); await expect(hint).toHaveCount(0); await page.reload(); await expect(page.locator('.map .spot').first()).toBeVisible(); await expect(hint).toHaveCount(0);
});
test('a rule is checked, announced, spreads and can be taken back', async ({ page }, info) => {
  await enter(page); const text = `The pub is closed (${info.project.name})`; await decree(page, text); await expect(page.locator('.home')).toBeVisible();
  await visit(page, 'Rules'); const law = page.locator('.law', { hasText: text }); await expect(law.locator('.changes li')).toHaveText('The pub is closed'); await expect(law).toContainText(/heard (the speech|it from someone)/, { timeout: 15_000 });
  await law.getByRole('button', { name: 'Remove this rule' }).click(); await expect(law).toContainText('removed on day'); await expect(law.getByRole('button', { name: 'Remove this rule' })).toHaveCount(0);
  await visit(page, 'News'); await part(page, 'Newspapers'); await expect(page.locator('.edition').first()).toBeVisible(); await visit(page, 'Government'); await part(page, 'How the town is doing'); await expect(page.locator('.trend')).toHaveCount(16); await expect(page.getByText('you can’t know this')).toBeVisible();
});
test('a shop tax is collected by a person, reported, and can be looked into', async ({ page }, info) => {
  test.setTimeout(240_000); // somebody has to walk to a shop first, and which one is up to the town
  await enter(page); await decree(page, `Shops pay a tax of 40% (${info.project.name})`);
  await visit(page, 'People'); await page.getByRole('searchbox').fill('shopkeeper'); const linked = page.locator('.linked button').first(); // whoever has had a visit has it on their page
  await expect(async () => { for (let i = 0; i < await page.locator('.everyone .person-card').count(); i++) { await page.locator('.everyone .person-card').nth(i).click(); await page.locator('#who').waitFor(); if (await linked.isVisible().catch(() => false)) return; await page.getByRole('button', { name: 'Back', exact: true }).click(); } throw new Error('no visit yet'); }).toPass({ timeout: 150_000 });
  await linked.click(); await expect(panel(page)).toContainText('What you were told'); await expect(panel(page)).toContainText('The town got'); await expect(panel(page)).not.toContainText('What really happened'); await fine(page);
  const check = panel(page).getByRole('button', { name: /Send someone to check/ }); if (await check.isEnabled().catch(() => false)) { await check.click(); await panel(page).getByLabel('Who do you send?').selectOption({ index: 3 }); await panel(page).getByRole('button', { name: 'Send them' }).click(); await expect(panel(page)).toContainText(/is asking around|was sent by you/, { timeout: 15_000 }); await expect(panel(page)).toContainText('was sent by you', { timeout: 60_000 }); }
  await panel(page).locator('.person-card').first().click(); await expect(panel(page)).toContainText('Talk with'); await page.goBack(); await expect(panel(page)).toContainText('What you were told'); // the browser's own Back works too
  await panel(page).getByRole('button', { name: 'Close all' }).click(); await expect(panel(page)).toHaveCount(0); await expect(page.getByRole('searchbox')).toHaveValue('shopkeeper');
});
test('buildings open, Escape closes, and secrets stay hidden until asked for', async ({ page }) => {
  await enter(page); await page.locator('.spot', { hasText: 'Market' }).click(); await expect(panel(page).getByRole('heading', { name: 'Market' })).toBeFocused(); await page.keyboard.press('Escape'); await expect(panel(page)).toHaveCount(0);
  await visit(page, 'People'); await page.locator('.everyone .person-card').first().click(); await expect(panel(page)).toContainText('About'); await expect(panel(page)).not.toContainText('What they are really like'); await page.getByRole('button', { name: 'See everything' }).click(); await expect(panel(page)).toContainText('What they are really like'); await page.getByRole('button', { name: 'See everything' }).click(); await expect(panel(page)).not.toContainText('What they are really like');
});
test('with everything visible, an event can be followed back to the decree', async ({ page }, info) => {
  await enter(page, true); await decree(page, `Every religion except Buddhism is banned (${info.project.name})`); await visit(page, 'People'); const lost = page.locator('.life li', { hasText: /lost their job as faith leader/ }).first();
  await expect(async () => { if (await panel(page).count()) await page.keyboard.press('Escape'); await page.getByRole('searchbox').fill('out of work'); for (let i = 0; i < await page.locator('.everyone .person-card').count(); i++) { await page.locator('.everyone .person-card').nth(i).click(); await page.locator('#who').waitFor(); await page.getByText('What happened to them').click(); if (await lost.isVisible().catch(() => false)) return; await page.keyboard.press('Escape'); } throw new Error('not found yet'); }).toPass({ timeout: 40_000 });
  await lost.getByRole('button', { name: 'Why?' }).click(); await expect(panel(page)).toContainText('Your rule'); await expect(panel(page)).toContainText('Who was hurt by it'); await fine(page);
});
test('people and the records answer questions, and an answer survives moving about', async ({ page }) => {
  await enter(page); await visit(page, 'People'); await page.locator('.everyone .person-card').first().click(); await page.locator('.ask input').fill('Are you happy here?'); await page.locator('.ask form button').click(); await visit(page, 'News'); await visit(page, 'People'); await page.locator('.everyone .person-card').first().click(); await expect(page.locator('.ask .turn')).toContainText('Are you happy here?', { timeout: 15_000 }); await expect(page.locator('.ask .turn')).toContainText('no real answer', { timeout: 15_000 }); await expect(page.locator('.ask')).not.toContainText('Doesn’t tell you');
  await visit(page, 'Town'); await page.getByRole('button', { name: 'Ask about the town' }).click(); await page.getByLabel('Ask a question about the town').fill('Who is out of work?'); await page.getByRole('button', { name: 'Ask', exact: true }).click(); await expect(page.locator('.ask .turn')).toContainText('Who is out of work?', { timeout: 15_000 });
});
test('what you are writing is still there after closing, moving about and reloading', async ({ page }) => {
  await enter(page); const write = async () => { await visit(page, 'Rules'); await page.getByRole('button', { name: 'Write a rule' }).click(); }; await write(); await page.locator('#text').fill('Half a though'); await page.keyboard.press('Escape'); await visit(page, 'People'); await write(); await expect(page.locator('#text')).toHaveValue('Half a though');
  await page.reload(); await expect(page.locator('#text')).toHaveValue('Half a though'); // the panel is still open as well
});
for (const scheme of ['light', 'dark'] as const) test(`every place is accessible and fits the screen, ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme }); await enter(page, scheme === 'dark'); await fine(page);
  for (const [place, parts] of [['People', ['Everyone', 'Groups and shops']], ['Government', ['Who decides', 'How the town is doing']], ['Rules', ['']], ['News', ['What you heard', 'Newspapers', 'Try another way']]] as const) { await visit(page, place); for (const p of parts) { if (p) await part(page, p); await fine(page); } }
  await visit(page, 'People'); await part(page, 'Everyone'); await page.locator('.everyone .person-card').first().click(); await expect(page.locator('#who')).toBeVisible(); for (const d of await page.locator('#who > details > summary').all()) await d.click(); await fine(page);
  await visit(page, 'Town'); await page.locator('.spot', { hasText: 'Factory' }).click(); await fine(page); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Write a rule' }).click(); await fine(page);
});
test('families are shown, and one can go from a child to their parent', async ({ page }) => {
  await enter(page); await visit(page, 'People'); await page.getByRole('searchbox').fill('schoolchild'); await page.locator('.everyone .person-card').first().click(); const family = panel(page).locator('.family'); await expect(family).toContainText('Parents'); await expect(family).toContainText('same home'); await fine(page);
  const parent = family.getByRole('button', { name: /(mother|father|parent), same home/ }).first(), name = (await parent.locator('b').textContent())!.split(',')[0]!; await parent.click(); await expect(panel(page).getByRole('heading', { level: 2 })).toContainText(name); await expect(panel(page).locator('.family')).toContainText('Children');
});
test('a town tells what happens in families, and says how new towns work', async ({ page }) => {
  await enter(page); await visit(page, 'Government'); await part(page, 'How the town is doing'); await expect(page.getByText(/Since day 1, \d+ bab(y was|ies were) born/)).toBeVisible(); await fine(page);
  await page.getByRole('button', { name: 'Reset', exact: true }).click(); await expect(page.getByText(/Babies are born and old people die/)).toBeVisible(); await page.getByRole('button', { name: 'No, keep my town' }).click();
});
