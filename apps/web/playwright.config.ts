import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/* Runs against the production build and the real server, with scripted minds instead of AI. Set BASE_URL to test a container or a live site. */
const external = process.env.BASE_URL;
export default defineConfig({
  testDir: 'e2e', timeout: 120_000, fullyParallel: true, forbidOnly: !!process.env.CI, retries: 0, workers: process.env.CI ? 2 : 6, reporter: 'list',
  use: { baseURL: external ?? 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: external ? undefined : { command: 'pnpm build && node ../server/src/main.ts', env: { AI_PROVIDER: 'demo', PORT: '4173', TOWN_SIZE: '60', DATA_DIR: mkdtempSync(join(tmpdir(), 'inthistown-')) }, url: 'http://127.0.0.1:4173', reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
