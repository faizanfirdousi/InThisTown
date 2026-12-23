import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/* Runs against the production build and the real server, with scripted minds instead of AI. Set BASE_URL to test a container or a live site. */
const external = process.env.BASE_URL;
const demo = (PORT: string) => ({ AI_PROVIDER: 'demo', PORT, TOWN_SIZE: '60', DATA_DIR: mkdtempSync(join(tmpdir(), 'inthistown-')) });
export default defineConfig({
  testDir: 'e2e', timeout: 120_000, fullyParallel: true, forbidOnly: !!process.env.CI, retries: 0, workers: process.env.CI ? 2 : 6, reporter: 'list',
  use: { baseURL: external ?? 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: external ? undefined : [
    { command: 'pnpm build && node ../server/src/main.ts', env: demo('4173'), url: 'http://127.0.0.1:4173', reuseExistingServer: false },
    { command: 'node e2e/story.ts && node ../server/src/main.ts', env: { ...demo('4175'), SECONDS_BETWEEN_MOMENTS: '60' }, url: 'http://127.0.0.1:4175/healthz', reuseExistingServer: false },
    { command: 'node ../server/src/main.ts', env: { ...demo('4174'), SECONDS_BETWEEN_MOMENTS: '1' }, url: 'http://127.0.0.1:4174/healthz', reuseExistingServer: false },
  ],
  projects: [
    { name: 'desktop', testIgnore: ['towns.spec.ts', 'groups.spec.ts'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'phone', testIgnore: ['towns.spec.ts', 'groups.spec.ts'], use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
    { name: 'firefox', testIgnore: ['towns.spec.ts', 'groups.spec.ts'], use: { ...devices['Desktop Firefox'] } },
    // Switches between towns, so it never runs against a live site.
    ...(external ? [] : [{ name: 'towns', testMatch: 'towns.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, baseURL: 'http://127.0.0.1:4174' } }, { name: 'groups', testMatch: 'groups.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, baseURL: 'http://127.0.0.1:4175' } }]),
  ],
});
