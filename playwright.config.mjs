// So ảnh chụp (visual regression): mỗi demo trên /components & /patterns × sáng/tối × điện thoại/máy tính.
// Ảnh gốc nằm ở tests/visual.spec.mjs-snapshots/ (commit). Đổi giao diện có chủ đích → npm run test:update.
// Ảnh gốc chụp trên Linux (máy chủ hub). Máy khác font khác → chạy trên máy chủ (scripts/release.sh tự chạy).
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide" } },
  use: { baseURL: "http://127.0.0.1:4179", reducedMotion: "reduce" },
  webServer: { command: "node scripts/serve.mjs 4179", url: "http://127.0.0.1:4179/", reuseExistingServer: false },
  projects: [
    { name: "phone-light", use: { viewport: { width: 390, height: 844 }, colorScheme: "light", deviceScaleFactor: 2 } },
    { name: "phone-dark", use: { viewport: { width: 390, height: 844 }, colorScheme: "dark", deviceScaleFactor: 2 } },
    { name: "desktop-light", use: { viewport: { width: 1280, height: 900 }, colorScheme: "light" } },
    { name: "desktop-dark", use: { viewport: { width: 1280, height: 900 }, colorScheme: "dark" } },
  ],
});
