// Visual regression: every demo on /components & /patterns × light/dark × phone/desktop.
// Baselines live in tests/visual.spec.mjs-snapshots/ (committed). Intentional UI change → npm run test:update.
// Baselines are rendered by the official Playwright image pinned to the @playwright/test version (mcr.microsoft.com/playwright:v<ver>-noble).
// Run the suite in that image: bash scripts/test-n100.sh (hub build machine, HO-132) — another OS/browser renders fonts differently.
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  // 15s: on a busy host two consecutive identical frames can take longer than the 5s default.
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide" } },
  use: { baseURL: "http://127.0.0.1:4179", reducedMotion: "reduce" },
  webServer: { command: "node scripts/serve.mjs 4179", url: "http://127.0.0.1:4179/", reuseExistingServer: false },
  projects: [
    { name: "phone-light", use: { viewport: { width: 390, height: 844 }, colorScheme: "light", deviceScaleFactor: 2 } },
    { name: "phone-dark", use: { viewport: { width: 390, height: 844 }, colorScheme: "dark", deviceScaleFactor: 2 } },
    { name: "desktop-light", use: { viewport: { width: 1280, height: 900 }, colorScheme: "light" } },
    { name: "desktop-dark", use: { viewport: { width: 1280, height: 900 }, colorScheme: "dark" } },
  ],
});
