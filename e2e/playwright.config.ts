import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'node:path';
import "./guard-e2e";

dotenv.config({
  path: path.resolve(__dirname, '.env'),
});

export default defineConfig({
  testDir: './tests',

  fullyParallel: false,
  workers: 1,

  retries: 0,
  timeout: 60_000,

  expect: {
    timeout: 10_000,
  },

  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],

  outputDir: 'test-results',

  use: {
    baseURL: 'http://localhost:5173',

    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',

    viewport: {
      width: 1440,
      height: 900,
    },
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
  ],

  webServer: [
    {
      name: 'Backend MarcellaERP',
      command: 'npm run dev',
      cwd: '../backend',
      url: 'http://localhost:3333/api/health',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      name: 'Frontend MarcellaERP',
      command: 'npm run dev',
      cwd: '../frontend',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
