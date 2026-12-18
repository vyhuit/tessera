import { test, expect } from "@playwright/test";

const SECTIONS = ["button", "list", "card", "field", "input-group", "number", "switch", "segmented", "chips", "badge", "meter", "banner", "empty", "avatar", "tiles", "code", "tabs", "range", "player", "table", "progress", "copy"];

test("components", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components");
  await page.evaluate(() => document.fonts.ready);
  for (const id of SECTIONS) {
    const stage = page.locator(`#${id} .demo__stage`).first();
    // Text above every stage has fractional heights, so a stage's page position is fractional and changes whenever
    // anything above it changes, re-antialiasing every edge in the shot. Move the stage onto a whole pixel with a
    // margin (a layout offset; text in a fractionally translated layer rasterises differently), then scroll to a
    // whole-pixel position (not scrollIntoViewIfNeeded, which depends on the previous scroll). Each snapshot then
    // depends only on its own section.
    await stage.evaluate((el) => {
      el.style.marginTop = "";
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.marginTop = `${parseFloat(getComputedStyle(el).marginTop) + Math.ceil(top) - top}px`;
      window.scrollTo({ top: Math.ceil(top) - 120, behavior: "instant" });
    });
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

// Regression (2026-12-18, seen in Posa): a long toast was wider than the phone (the toaster's implicit grid track grew
// to the text). It must stay on screen and wrap instead of being cut.
test("long toast stays on screen and wraps", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/components");
  await page.evaluate(() => Tessera.toast("Attached to the right hand. Change it under Attach to hand in the Prop panel.", { tone: "ok" }));
  const t = page.locator(".tess-toast").last();
  await expect(t).toBeVisible();
  const box = await t.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(15);
  expect(box.x + box.width).toBeLessThanOrEqual(345);
  const lines = await t.locator(".tess-toast__text").evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  expect(lines).toBeGreaterThanOrEqual(2);
  expect(await t.locator(".tess-toast__text").evaluate((el) => el.scrollHeight <= el.clientHeight + 1), "whole text visible").toBe(true);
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

// ── TESS-32: focus moved to a dialog/sheet title must not draw a ring (iPad Safari showed one around every title).
// A key press first puts Chromium in "keyboard modality", the same state that made iPad Safari match :focus-visible.
test("no focus ring on the title of a dialog or sheet; buttons keep theirs", async ({ page }) => {
  await page.goto("/components#dialog");
  await page.keyboard.press("Shift");
  page.evaluate(() => Tessera.confirm({ title: "Cancel the active plan?", confirmLabel: "Cancel plan", tone: "danger" }));
  const title = page.locator(".tess-dialog__title");
  await expect(title).toBeFocused();
  expect(await title.evaluate((el) => el.matches(":focus-visible")), "keyboard modality reproduced").toBe(true);
  expect(await title.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
  await page.keyboard.press("Tab");
  const btn = page.locator(".tess-dialog button:focus");
  expect(await btn.evaluate((el) => getComputedStyle(el).outlineStyle), "Tab still shows the ring").toBe("solid");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tess-dialog")).toHaveCount(0);

  await page.keyboard.press("Shift");
  await page.evaluate(() => { window.__s = Tessera.sheet({ title: "Edit", content: "<p>Body</p>" }); });
  const st = page.locator("dialog[open] .tess-sheet__title");
  await expect(st).toBeFocused();
  expect(await st.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
  await page.evaluate(() => window.__s.close());
});

// ── TESS-33: touch gestures. Real touch events through the Chrome DevTools Protocol (Chromium projects).
test.describe("touch gestures", () => {
  test.use({ hasTouch: true });

  // Drag one finger from → to in `steps` moves, `ms` apart (fast = a flick, slow = a careful drag)
  // Double-tap with explicit event timestamps 100ms apart. CDP waits for the page to handle each event, and the
  // first tap on a zoomed image waits for a heavy frame (~200ms on the release server), so wall-clock taps 80ms
  // apart reached the viewer ~270–300ms apart — at its 300ms double-tap limit (flaky). Real taps carry the time
  // the finger touched, which is what the timestamp parameter reproduces.
  async function doubleTap(cdp, p) {
    const t0 = Date.now() / 1000;
    for (const [type, dt] of [["touchStart", 0], ["touchEnd", 0.04], ["touchStart", 0.1], ["touchEnd", 0.14]])
      await cdp.send("Input.dispatchTouchEvent", { type, timestamp: t0 + dt, touchPoints: type === "touchStart" ? [{ x: p.x, y: p.y }] : [] });
  }
  async function drag(page, from, to, { steps = 8, ms = 16 } = {}) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y }] });
    for (let i = 1; i <= steps; i++) {
      await page.waitForTimeout(ms);
      const x = from.x + ((to.x - from.x) * i) / steps, y = from.y + ((to.y - from.y) * i) / steps;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
    await page.waitForTimeout(ms);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  }
  const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

  test("sheet: drag right closes the side panel (wide), drag down closes the bottom sheet (phone)", async ({ page }) => {
    await page.goto("/components#sheet");
    const wide = page.viewportSize().width >= 720;
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "Edit profile", side: true, tall: true, content: "<p>Body</p>".repeat(3) }); });
    const panel = page.locator("dialog.tess-sheet--side .tess-sheet__panel");
    await expect(panel).toBeVisible();
    await page.waitForTimeout(100);
    const c = await center(panel);
    // a short slow drag snaps back
    await drag(page, c, wide ? { x: c.x + 50, y: c.y } : { x: c.x, y: c.y + 50 }, { steps: 10, ms: 40 });
    await page.waitForTimeout(200);
    await expect(page.locator("dialog.tess-sheet--side")).toHaveAttribute("open", "");
    // dragging the wrong way does nothing
    await drag(page, c, wide ? { x: c.x - 200, y: c.y } : { x: c.x, y: c.y - 200 });
    await page.waitForTimeout(200);
    await expect(page.locator("dialog.tess-sheet--side")).toHaveAttribute("open", "");
    // a flick closes it
    await drag(page, c, wide ? { x: c.x + 200, y: c.y } : { x: c.x, y: c.y + 200 });
    await expect(page.locator("dialog.tess-sheet--side")).toHaveCount(0, { timeout: 2000 });
    expect(await page.evaluate(() => document.documentElement.classList.contains("tess-locked"))).toBe(false);
  });

  test("sheet: drag down closes the centred card too", async ({ page }) => {
    await page.goto("/components#sheet");
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "User", content: "<p>Body</p>" }); });
    const bar = page.locator("dialog[open] .tess-sheet__bar");
    await expect(bar).toBeVisible();
    await page.waitForTimeout(100);
    const c = await center(bar);
    await drag(page, { x: c.x - 60, y: c.y }, { x: c.x - 60, y: c.y + 220 });
    await expect(page.locator("dialog.tess-sheet[open]")).toHaveCount(0, { timeout: 2000 });
  });

  test("sheet: a drag that starts in a text field or a scrolled list scrolls/edits instead", async ({ page }) => {
    await page.goto("/components#sheet");
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "Edit", content: '<input class="tess-input" id="gf" value="x">' + "<p>Row</p>".repeat(80) }); });
    const field = page.locator("#gf");
    await expect(field).toBeVisible();
    await page.waitForTimeout(100);
    const f = await center(field);
    await drag(page, f, { x: f.x, y: f.y + 200 });
    await page.waitForTimeout(200);
    await expect(page.locator("dialog.tess-sheet[open]")).toHaveCount(1);
    // body scrolled down → dragging down scrolls back up first
    await page.evaluate(() => { window.__s.body.scrollTop = 400; });
    const b = await center(page.locator("dialog[open] .tess-sheet__body"));
    await drag(page, b, { x: b.x, y: b.y + 150 });
    await page.waitForTimeout(200);
    await expect(page.locator("dialog.tess-sheet[open]")).toHaveCount(1);
    await page.evaluate(() => window.__s.close());
  });

  test("viewer: swipe to change image, pinch and double-tap to zoom, swipe down to close", async ({ page }) => {
    await page.goto("/components#viewer");
    await page.evaluate(() => { window.__v = Tessera.viewer({ items: ["/assets/sample-1.svg", "/assets/sample-2.svg", "/assets/sample-3.svg"] }); });
    const v = page.locator("dialog.tess-viewer");
    const stage = v.locator(".tess-viewer__stage");
    await expect(v.locator(".tess-viewer__count")).toHaveText("1 / 3");
    await page.waitForTimeout(100);
    const c = await center(stage);
    await drag(page, c, { x: c.x - 160, y: c.y });
    await expect(v.locator(".tess-viewer__count")).toHaveText("2 / 3");
    await drag(page, c, { x: c.x + 160, y: c.y });
    await expect(v.locator(".tess-viewer__count")).toHaveText("1 / 3");

    // pinch out
    const cdp = await page.context().newCDPSession(page);
    const two = (d) => [{ x: c.x - d, y: c.y, id: 0 }, { x: c.x + d, y: c.y, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: two(30) });
    for (const d of [50, 70, 90, 110]) { await page.waitForTimeout(16); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: two(d) }); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.__v.zoom)).toBeGreaterThan(3);
    // while zoomed a sideways drag pans the image, it doesn't change it
    await drag(page, c, { x: c.x - 120, y: c.y });
    await expect(v.locator(".tess-viewer__count")).toHaveText("1 / 3");
    // double-tap → back to 1×
    await doubleTap(cdp, c);
    await expect.poll(() => page.evaluate(() => window.__v.zoom)).toBe(1);
    // double-tap again → 2.5×, keys + − 0
    await doubleTap(cdp, c);
    await expect.poll(() => page.evaluate(() => window.__v.zoom)).toBe(2.5);
    await page.keyboard.press("0");
    await expect.poll(() => page.evaluate(() => window.__v.zoom)).toBe(1);
    await page.keyboard.press("+");
    await expect.poll(() => page.evaluate(() => window.__v.zoom)).toBe(1.5);
    await page.keyboard.press("0");
    await cdp.detach();

    // swipe down closes
    await drag(page, c, { x: c.x, y: c.y + 200 });
    await expect(page.locator("dialog.tess-viewer")).toHaveCount(0, { timeout: 2000 });
    expect(await page.evaluate(() => document.documentElement.classList.contains("tess-locked"))).toBe(false);
  });

  test("toast: swipe sideways or up to dismiss", async ({ page }) => {
    await page.goto("/components#toast");
    for (const dir of [{ x: 160, y: 0 }, { x: 0, y: -80 }]) {
      await page.evaluate(() => Tessera.toast("Swipe me", { duration: 60000 }));
      const t = page.locator(".tess-toast", { hasText: "Swipe me" });
      await expect(t).toBeVisible();
      await page.waitForTimeout(300);
      const c = await center(t);
      await drag(page, c, { x: c.x + dir.x, y: c.y + dir.y });
      await expect(t).toHaveCount(0, { timeout: 2000 });
    }
    // a small slow drag snaps back and keeps the toast
    await page.evaluate(() => Tessera.toast("Stay", { duration: 60000 }));
    const t = page.locator(".tess-toast", { hasText: "Stay" });
    await page.waitForTimeout(300);
    const c = await center(t);
    await drag(page, c, { x: c.x + 30, y: c.y }, { steps: 10, ms: 40 });
    await page.waitForTimeout(400);
    await expect(t).toBeVisible();
  });
});
