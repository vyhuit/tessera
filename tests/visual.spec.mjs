import { test, expect } from "@playwright/test";

const SECTIONS = ["button", "list", "card", "field", "switch", "segmented", "badge", "meter", "banner", "empty", "avatar", "tiles", "code", "copy"];

test("components", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components");
  await page.evaluate(() => document.fonts.ready);
  for (const id of SECTIONS) {
    const stage = page.locator(`#${id} .demo__stage`).first();
    await stage.scrollIntoViewIfNeeded();
    await expect(stage, id).toHaveScreenshot(`${id}.png`, { mask: [page.locator(".tess-skeleton, .tess-spinner, .is-busy")] });
  }
  expect(errors).toEqual([]);
});

test("sheet opens", async ({ page }) => {
  await page.goto("/components#sheet");
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: "Open sheet (declarative)" }).click();
  const panel = page.locator("#demo-sheet .tess-sheet__panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(450);
  await expect(panel).toHaveScreenshot("sheet.png");
  await page.keyboard.press("Escape");
  await expect(page.locator("#demo-sheet dialog")).not.toHaveAttribute("open", "", { timeout: 2000 });
});

test("confirm dialog resolves with the result", async ({ page }) => {
  await page.goto("/components#dialog");
  await page.evaluate(() => document.fonts.ready);
  const p = page.evaluate(() => Tessera.confirm({ title: "Cancel the active plan?", text: "This user drops to the free plan right away.", confirmLabel: "Cancel plan", tone: "danger" }));
  const panel = page.locator(".tess-dialog__panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(300);
  await expect(panel).toHaveScreenshot("confirm.png");
  await page.locator(".tess-dialog").getByRole("button", { name: "Cancel plan", exact: true }).click();
  expect(await p).toBe(true);
});

test("prompt validates input", async ({ page }) => {
  await page.goto("/components");
  const p = page.evaluate(() => Tessera.prompt({ title: "Number", required: true, validate: (v) => (/^\d+$/.test(v) ? "" : "Numbers only") }));
  await page.locator(".tess-dialog input").fill("abc");
  await page.keyboard.press("Enter");
  await expect(page.locator(".tess-dialog .tess-field__error")).toHaveText("Numbers only");
  await page.locator(".tess-dialog input").fill("42");
  await page.keyboard.press("Enter");
  expect(await p).toBe("42");
});

test("segmented: keyboard + change event", async ({ page }) => {
  await page.goto("/components#segmented");
  const seg = page.locator("#segmented tess-segmented").first();
  await page.evaluate(() => document.querySelector("#segmented tess-segmented").addEventListener("change", (e) => (window.__seg = e.detail.value), { once: true }));
  await seg.locator("button").first().focus();
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => window.__seg)).toBe("7d");
  await expect(seg.locator('button[value="7d"]')).toHaveAttribute("aria-pressed", "true");
});

test("app shell pattern", async ({ page }) => {
  await page.goto("/patterns");
  await page.evaluate(() => document.fonts.ready);
  const phone = page.locator(".phone").first();
  await phone.scrollIntoViewIfNeeded();
  await expect(phone).toHaveScreenshot("shell.png");
});

test("no horizontal overflow", async ({ page }) => {
  for (const path of ["/", "/start", "/tokens", "/components", "/patterns", "/themes", "/changelog"]) {
    await page.goto(path);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, path).toBeLessThanOrEqual(0);
  }
});

// Regression (2026-12-14): the table-of-contents scrollspy called scrollIntoView(), which also scrolled the
// page and killed momentum scrolling on mobile. The spy may only move the chip strip, never the page.
test("scrollspy never moves the page", async ({ page }) => {
  await page.goto("/components", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Let late demo layout settle first (a demo grows ~400ms after load — tracked separately), so a
  // shift from that isn't mistaken for the scrollspy moving the page.
  await page.waitForTimeout(800);
  for (const y of [1500, 4000, 7000]) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(700);
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - y), `scrollY after ${y}`).toBeLessThanOrEqual(1);
  }
  const strip = page.locator(".toc-chips");
  if (await strip.isVisible()) {
    expect(await strip.evaluate((el) => el.scrollLeft), "chip strip followed along").toBeGreaterThan(0);
    await expect(strip.locator("a.is-on")).toHaveCount(1);
  }
});
