import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../backend/.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const database = process.env.TEST_DATABASE_URL;
if (!database || !new URL(database).pathname.endsWith('_test')) {
  throw new Error('Set TEST_DATABASE_URL to a migrated and seeded *_test database.');
}

const baseURL = 'http://127.0.0.1:5183';
const apiURL = 'http://127.0.0.1:3011';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  workers: 1,
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'],
    launchOptions: { executablePath: process.env.CODELAB_CHROMIUM || undefined },
  } }],
  webServer: [
    {
      command: 'npm --prefix ../backend start',
      url: apiURL + '/api/v1/health',
      env: { DATABASE_URL: database, PORT: '3011', APP_ORIGIN: baseURL },
    },
    {
      command: 'npm run dev -- --port 5183',
      url: baseURL,
      env: { VITE_CODELAB_DEMO: '1', CODELAB_API_TARGET: apiURL },
    },
  ],
});
