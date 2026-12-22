import { defineConfig } from '@playwright/test';

/** iPhone-Hochformat in Chromium (WebKit ist in dieser Umgebung nicht vorinstalliert). */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/RealmForge/',
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
    serviceWorkers: 'block',
    actionTimeout: 15_000,
  },
  projects: [
    { name: 'iphone' },
    // Kleinste unterstützte Bauart; nur die mit @kern markierten Abläufe.
    { name: 'iphone-se', grep: /@kern/, use: { viewport: { width: 375, height: 667 } } },
  ],
  webServer: {
    // Unterpfad wie auf GitHub Pages, damit relative Pfade mitgeprüft werden.
    command: 'npx vite preview --port 4173 --strictPort --base /RealmForge/',
    url: 'http://localhost:4173/RealmForge/',
    reuseExistingServer: !process.env.CI,
  },
});
