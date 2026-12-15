import { test, expect } from "@playwright/test";

const SECTIONS = ["button", "list", "card", "field", "switch", "segmented", "chips", "badge", "meter", "banner", "empty", "avatar", "tiles", "code", "copy"];

test("components", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components");
  await page.evaluate(() => document.fonts.ready);
  for (const id of SECTIONS) {
    const stage = page.locator(`#${id} .demo__stage`).first();
    // Scroll to an exact whole-pixel position (not scrollIntoViewIfNeeded): where that lands depends
    // on the previous scroll, and a sub-pixel difference re-antialiases every edge in the shot.
    await stage.evaluate((el) => window.scrollTo({ top: Math.round(el.getBoundingClientRect().top + window.scrollY) - 120, behavior: "instant" }));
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

test("side sheet: right panel on wide screens, bottom sheet on phones, sticky footer", async ({ page }, info) => {
  await page.goto("/components#sheet");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { window.__s = Tessera.sheet({ title: "Edit profile", side: true, tall: true, content: "<p>Body</p>", footer: '<span class="tess-small" style="flex:1">Saved</span><button class="tess-btn">Done</button>' }); });
  const panel = page.locator("dialog.tess-sheet--side .tess-sheet__panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(450);
  const box = await panel.boundingBox();
  const vw = page.viewportSize().width, vh = page.viewportSize().height;
  if (vw >= 720) {
    expect(Math.round(box.x + box.width), "docked to the right edge").toBe(vw);
    expect(Math.round(box.height), "full height").toBe(vh);
    expect(box.width).toBeLessThanOrEqual(480);
  } else {
    expect(Math.round(box.y + box.height), "bottom sheet").toBe(vh);
    expect(box.height, "tall ≈ 90% of the screen").toBeGreaterThan(vh * 0.85);
  }
  await expect(page.locator("dialog.tess-sheet--side .tess-sheet__foot")).toBeVisible();
  await expect(panel).toHaveScreenshot("sheet-side.png");
  // Long content scrolls inside the body: the panel keeps its height and the footer stays on screen.
  await page.evaluate(() => window.__s.setContent("<p>Row</p>".repeat(80)));
  const tall = await panel.boundingBox();
  expect(Math.round(tall.height), "long content does not grow the panel").toBe(Math.round(box.height));
  const foot = await page.locator("dialog.tess-sheet--side .tess-sheet__foot").boundingBox();
  expect(foot.y + foot.height, "footer stays on screen").toBeLessThanOrEqual(vh + 0.5);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.tess-sheet--side")).toHaveCount(0, { timeout: 2000 });
  expect(await page.evaluate(() => document.documentElement.classList.contains("tess-locked")), "scroll unlocked").toBe(false);
});

test("viewer: next/prev, keys, panel, setItems, Esc", async ({ page }) => {
  await page.goto("/components#viewer");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    window.__changes = [];
    window.__v = Tessera.viewer({
      items: [{ src: "/assets/sample-1.svg", alt: "One" }, "/assets/sample-2.svg", { src: "/assets/sample-3.svg", alt: "Three" }],
      side: (it, i) => `<div class="tess-viewer__side-body"><h3 class="tess-h3" id="vt">${Tessera.esc(it.alt || "no alt")} #${i + 1}</h3></div><div class="tess-viewer__side-foot"><button class="tess-btn">Use</button></div>`,
      onChange: (i) => window.__changes.push(i),
    });
  });
  const v = page.locator("dialog.tess-viewer");
  await expect(v).toBeVisible();
  await expect(v.locator(".tess-viewer__count")).toHaveText("1 / 3");
  await expect(v.locator("#vt")).toHaveText("One #1");
  await page.waitForTimeout(400);
  await expect(v).toHaveScreenshot("viewer.png");
  await page.keyboard.press("ArrowRight");
  await expect(v.locator(".tess-viewer__count")).toHaveText("2 / 3");
  await expect(v.locator("#vt")).toHaveText("no alt #2");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(v.locator(".tess-viewer__count")).toHaveText("3 / 3");
  expect(await page.evaluate(() => window.__changes)).toEqual([1, 0, 2]);
  await page.evaluate(() => window.__v.setItems(["/assets/sample-1.svg"], 0));
  await expect(v.locator(".tess-viewer__count")).toHaveText("");
  await expect(v.locator(".tess-viewer__nav--next")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.tess-viewer")).toHaveCount(0, { timeout: 2000 });
  expect(await page.evaluate(() => document.documentElement.classList.contains("tess-locked"))).toBe(false);
  // an empty list closes it
  await page.evaluate(() => { window.__w = Tessera.viewer({ items: ["/assets/sample-1.svg"] }); window.__w.setItems([]); });
  await expect(page.locator("dialog.tess-viewer")).toHaveCount(0, { timeout: 2000 });
});

test("chips toggle aria-pressed", async ({ page }) => {
  await page.goto("/components#chips");
  const chip = page.locator("#chips .tess-chips").first().getByRole("button", { name: "Game" });
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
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
