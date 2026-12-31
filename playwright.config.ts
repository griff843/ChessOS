import { defineConfig, devices } from "@playwright/test";
import { E2E_OUT_DIR, E2E_PGN_DIR } from "./tests/e2e-paths";

const E2E_PORT = Number(process.env.CHESS_OS_E2E_PORT ?? "3401");
const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./tests/global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  timeout: 30_000,

  use: {
    baseURL: E2E_BASE_URL,
    trace: "on-first-retry",
    // Set this only to use a browser Playwright did not install itself.
    launchOptions: { executablePath: process.env.CHESS_OS_CHROMIUM_PATH || undefined },
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: {
    command: "node scripts/dev-web-e2e.mjs",
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
    // Keeps the tests away from the real games, sessions and progress.
    env: {
      CHESS_OS_OUT_DIR: E2E_OUT_DIR,
      PGN_DIR: E2E_PGN_DIR,
      CHESS_COM_API_URL: "http://127.0.0.1:4555",
    },
  },
});
