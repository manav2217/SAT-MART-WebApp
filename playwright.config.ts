import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests against the real local API, started with the backend's
 * docker-compose.test.yml (which accepts test tokens; nobody can receive SMS
 * codes here). Nothing here talks to Supabase or any deployed system.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    // Signs in with test tokens instead of SMS codes. Only these tests do.
    env: { VITE_AUTH_MODE: 'test' },
    url: 'http://localhost:5173',
    // A dashboard already running (with phone sign-in) would not take test tokens.
    reuseExistingServer: false,
  },
})
