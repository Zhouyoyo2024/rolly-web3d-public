import { defineConfig } from "@playwright/test";
import { launchOptions } from "./playwright.qa.config";
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/prod.spec.ts",
  timeout: 120000,
  workers: 1,
  use: {
    launchOptions,
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 960, height: 540 },
  },
  webServer: { command: "npm run preview", url: "http://127.0.0.1:4173" },
});
