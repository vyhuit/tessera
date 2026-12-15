// Visual regression: every demo on /components & /patterns × light/dark × phone/desktop.
// Baselines live in tests/visual.spec.mjs-snapshots/ (committed). Intentional UI change → npm run test:update.
// Baselines are captured on Linux (the release server). Other machines render fonts differently → run there (scripts/release.sh does).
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
