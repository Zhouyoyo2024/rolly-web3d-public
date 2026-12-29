import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export const launchOptions = {
  executablePath: process.env.ROLLY_CHROMIUM_PATH || (existsSync("/usr/lib/chromium/chromium")
    ? "/usr/bin/chromium"
    : undefined),
  args: ["--enable-unsafe-swiftshader"],
};
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/qa.spec.ts",
  timeout: 180000,
  workers: 1,
  use: {
    launchOptions,
    baseURL: "http://127.0.0.1:5179",
    viewport: { width: 800, height: 450 },
  },
  webServer: {
    command: "npm run dev:qa",
    url: "http://127.0.0.1:5179",
    reuseExistingServer: true,
  },
});
