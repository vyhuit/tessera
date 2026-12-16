// Behaviour + layout tests for 1.5.0: phone-safe pages (no horizontal overflow), tabs, workspace, player, style presets.
import { test, expect } from "@playwright/test";

const LAYOUTS = ["dashboard", "inbox", "editor", "settings", "chat", "kanban", "media", "landing", "pricing", "article", "gallery", "feed", "auth", "checkout"];
const PAGES = ["/", "/start", "/tokens", "/components", "/patterns", "/layouts", "/themes", "/changelog", ...LAYOUTS.map((l) => `/layouts/${l}/`)];

// The page itself must never scroll sideways; wide content scrolls inside its own box.
test("no horizontal overflow at 360px (catalog + every layout, every style)", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-light", "one viewport is enough; the check sets its own width");
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 360, height: 760 });
  const bad = [];
  for (const u of PAGES) {
    for (const style of u.startsWith("/layouts/") ? ["modern", "classic", "bold", "soft", "minimal"] : ["modern"]) {
      await page.goto(`${u}?style=${style}`, { waitUntil: "domcontentloaded" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      if (sw > cw + 1) bad.push(`${u}?style=${style}: ${sw} > ${cw}`);
    }
  }
  expect(bad).toEqual([]);
});

test("tabs: click, arrow keys, panels hidden, tess-tab event", async ({ page }) => {
  await page.goto("/components#tabs");
  const list = page.locator("#tabs [role=tablist]");
  await page.evaluate(() => { window.__tabs = []; document.querySelector("#tabs [role=tablist]").addEventListener("tess-tab", (e) => window.__tabs.push([e.detail.id, e.detail.reselect])); });
  await list.getByRole("tab", { name: "Voice" }).click();
  await expect(page.locator("#p-voice")).toBeVisible();
  await expect(page.locator("#p-look")).toBeHidden();
  await expect(list.getByRole("tab", { name: "Voice" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#p-story")).toBeVisible();
  await expect(list.getByRole("tab", { name: "Story" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(page.locator("#p-look")).toBeVisible();
  await list.getByRole("tab", { name: "Look" }).click();
  expect(await page.evaluate(() => window.__tabs)).toEqual([["p-voice", false], ["p-story", false], ["p-look", false], ["p-look", true]]);
});

test("workspace: panel beside the canvas on wide screens, under it on phones; re-tap collapses; tess-resize", async ({ page }, info) => {
  await page.goto("/layouts/editor/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => document.fonts.ready);
  const ws = page.locator("tess-workspace");
  const main = await page.locator(".tess-workspace__main").boundingBox();
  const panel = await page.locator(".tess-workspace__panel").boundingBox();
  const vw = page.viewportSize().width;
  if (vw >= 900) {
    expect(panel.x, "panel right of the canvas").toBeGreaterThanOrEqual(main.x + main.width - 1);
    expect(Math.round(panel.width)).toBe(360);
  } else {
    expect(panel.y, "panel under the canvas").toBeGreaterThanOrEqual(main.y + main.height - 1);
    await page.evaluate(() => { window.__rs = 0; document.querySelector("tess-workspace").addEventListener("tess-resize", () => window.__rs++); });
    await page.getByRole("tab", { name: "Style" }).click();          // already open → collapse
    await expect(ws).toHaveAttribute("collapsed", "");
    await expect(page.locator(".tess-workspace__body")).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__rs), { message: "canvas told to re-measure" }).toBeGreaterThan(0);
    await page.getByRole("tab", { name: "Text" }).click();           // another tab → open again, on that tab
    await expect(ws).not.toHaveAttribute("collapsed", "");
    await expect(page.locator("#i-text")).toBeVisible();
  }
  // the page itself never scrolls: one screen tall, only main areas scroll
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
});

test("player: binds a controller, play/pause, seek, time text, events", async ({ page }) => {
  await page.goto("/components#player");
  await page.evaluate(() => {
    window.__ev = [];
    const c = { paused: true, currentTime: 0, duration: 125, play() { this.paused = false; }, pause() { this.paused = true; } };
    window.__c = c;
    const p = document.getElementById("demo-player");
    p.media = c;
    p.addEventListener("tess-toggle", (e) => window.__ev.push(["toggle", e.detail.playing]));
    p.addEventListener("tess-seek", (e) => window.__ev.push(["seek", Math.round(e.detail.time)]));
  });
  const bar = page.locator("#demo-player");
  await expect(bar.locator(".tess-player__dur")).toHaveText("2:05");
  await bar.getByRole("button", { name: "Play" }).click();
  expect(await page.evaluate(() => window.__c.paused)).toBe(false);
  await expect(bar.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.evaluate(() => { window.__c.currentTime = 61; });
  await expect(bar.locator(".tess-player__cur")).toHaveText("1:01");
  await bar.locator(".tess-player__seek").focus();
  await page.keyboard.press("k");
  expect(await page.evaluate(() => window.__c.paused)).toBe(true);
  await page.evaluate(() => document.getElementById("demo-player").seek(100, { user: true }));
  await expect(bar.locator(".tess-player__cur")).toHaveText("1:40");
  expect(await page.evaluate(() => window.__ev)).toEqual([["toggle", true], ["toggle", false], ["seek", 100]]);
});

test("style presets: attribute swaps tokens; Tessera.style API", async ({ page }) => {
  await page.goto("/layouts/settings/?style=classic", { waitUntil: "domcontentloaded" });
  const v = () => page.evaluate(() => [getComputedStyle(document.documentElement).getPropertyValue("--tess-radius-md").trim(), getComputedStyle(document.querySelector(".tess-list")).borderRadius]);
  expect(await v()).toEqual(["4px", "6px"]);
  await page.evaluate(() => Tessera.style.set("soft"));
  expect(await page.evaluate(() => document.documentElement.dataset.tessStyle)).toBe("soft");
  expect((await v())[0]).toBe("18px");
  await page.evaluate(() => Tessera.style.set("modern"));
  expect(await page.evaluate(() => document.documentElement.hasAttribute("data-tess-style"))).toBe(false);
  expect(await page.evaluate(() => Tessera.style.list)).toEqual(["modern", "classic", "bold", "soft", "minimal"]);
});

test("manifest.json + llms.txt describe the catalog", async ({ request }) => {
  const m = await (await request.get("/manifest.json")).json();
  expect(m.components.map((c) => c.id)).toEqual(expect.arrayContaining(["button", "tabs", "range", "player", "table", "progress", "sheet"]));
  expect(m.components.find((c) => c.id === "button").examples[0]).toContain("tess-btn");
  expect(m.layouts).toHaveLength(LAYOUTS.length);
  expect(m.layouts[0].html).toContain("<!doctype html>");
  expect(m.styles.map((s) => s.id)).toEqual(["modern", "classic", "bold", "soft", "minimal"]);
  const t = await (await request.get("/llms.txt")).text();
  expect(t).toContain("/manifest.json");
});
