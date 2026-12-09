import { defineConfig } from "@playwright/test";
import path from "node:path";
import os from "node:os";

export default defineConfig({
  testDir: "./tests/ui",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3107",
    browserName: "chromium",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run dev",
      url: "http://127.0.0.1:3107/api/public/bootstrap",
      reuseExistingServer: false,
      env: {
        NODE_ENV: "test",
        LOCAL_APP_ORIGINS: "http://127.0.0.1:3108",
        DISABLE_HMR: "true",
        PORT: "3107",
        DB_PATH: path.join(os.tmpdir(), `construir-ui-${process.pid}.db`),
        PAYMENT_GATEWAY_MODE: "sandbox",
      },
    },
    {
      command: "node --import tsx scripts/serve-local-test.ts",
      url: "http://127.0.0.1:3108/",
      reuseExistingServer: false,
    },
  ],
});
