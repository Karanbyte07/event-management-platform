import { resolve } from 'node:path'
import { defineConfig } from '@playwright/test'

const frontendRoot = process.cwd()
const backendRoot = resolve(frontendRoot, '..', 'backend')
const python =
  process.env.PYTHON ||
  resolve(
    backendRoot,
    '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  )

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  globalSetup: './e2e/global-setup.js',
  use: {
    baseURL: 'http://127.0.0.1:5181',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  webServer: [
    {
      command: `"${python}" -m uvicorn app.main:app --host 127.0.0.1 --port 8012`,
      cwd: backendRoot,
      url: 'http://127.0.0.1:8012/health/db',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        DATABASE_URL: process.env.TEST_DATABASE_URL || '',
        CORS_ORIGINS: 'http://127.0.0.1:5181',
        SMTP_HOST: '',
        SMTP_USERNAME: '',
        SMTP_PASSWORD: '',
        SMTP_FROM_EMAIL: '',
      },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5181 --strictPort --bypass-lock',
      cwd: frontendRoot,
      url: 'http://127.0.0.1:5181/login',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        VITE_API_BASE_URL: 'http://127.0.0.1:8012/api',
      },
    },
  ],
})
