import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests against the real local API (backend: `docker compose up`).
 * Nothing here talks to Supabase or any deployed system.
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
    env: { VITE_AUTH_MODE: 'local' },
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
})
