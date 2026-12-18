// Behaviour of the form pieces added in 1.6.0: input group helpers, stepper, money input, PIN, menu.
import { test, expect } from "@playwright/test";

const phone = (info) => (info.project.use.viewport?.width ?? 1280) < 720;

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => { throw e; });
});

test("input group: clear button hides when empty, reveal toggles the password, focus ring on the group", async ({ page }) => {
  await page.goto("/components#input-group");
  const group = page.locator("#input-group .tess-input-group").first();
  const input = group.locator("input");
  const clear = group.locator("[data-tess-clear]");
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(clear).toBeHidden();
  await input.fill("an");
  await expect(clear).toBeVisible();
  // ring is drawn by the group
  const shadow = await group.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).not.toBe("none");

  const pw = page.locator('#input-group input[autocomplete="current-password"]');
  const reveal = page.locator("#input-group [data-tess-reveal]");
  await expect(reveal).toHaveAttribute("aria-pressed", "false");
  await reveal.click();
  await expect(pw).toHaveAttribute("type", "text");
  await expect(reveal).toHaveAttribute("aria-pressed", "true");
  await expect(reveal.locator("tess-icon")).toHaveAttribute("name", "eye-off");
  await reveal.click();
  await expect(pw).toHaveAttribute("type", "password");
});

test("input group: invalid input marks the group; textarea grows and the box stays phone-safe", async ({ page }) => {
  await page.goto("/components#input-group");
  const g = page.locator("#input-group .tess-input-group--pill");
  const ta = g.locator("textarea");
  const h0 = (await g.boundingBox()).height;
  await ta.fill("line one\nline two\nline three");
  const h1 = (await g.boundingBox()).height;
  // field-sizing: content (Chromium) grows the box; it must never exceed the cap
  expect(h1).toBeGreaterThanOrEqual(h0);
  expect(h1).toBeLessThanOrEqual(170);
  const box = await g.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  await page.evaluate(() => document.querySelector("#input-group .tess-input-group__input").setAttribute("aria-invalid", "true"));
  const bad = await page.evaluate(() => { const d = document.createElement("div"); d.style.color = "var(--tess-color-bad)"; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  // (border-color has a short transition → poll)
  await expect.poll(() => page.locator("#input-group .tess-input-group").first().evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(bad);
});

test("stepper: −/+ clamp to min/max, disable at the ends, arrows step, typed values clamp on change", async ({ page }) => {
  await page.goto("/components#number");
  const st = page.locator("#number tess-stepper").first();   // sets: 1..10, value 3
  const input = st.locator("input");
  const [dec, inc] = [st.locator(".tess-stepper__btn").first(), st.locator(".tess-stepper__btn").last()];
  await expect(dec).toHaveAttribute("aria-label", "Decrease");
  await inc.click();
  await expect(input).toHaveValue("4");
  for (let i = 0; i < 3; i++) await dec.click();
  await expect(input).toHaveValue("1");
  await expect(dec).toBeDisabled();
  await input.fill("42");
  await input.blur();
  await expect(input).toHaveValue("10");
  await expect(inc).toBeDisabled();
  await input.focus();
  await page.keyboard.press("ArrowDown");
  await expect(input).toHaveValue("9");
  // large size: 52px buttons
  expect((await page.locator('#number tess-stepper[size="lg"] .tess-stepper__btn').first().boundingBox()).height).toBeGreaterThanOrEqual(52);
  // decimals follow the step: 40 + 2.5
  const kg = page.locator("#number tess-stepper[unit] input");
  await page.locator("#number tess-stepper[unit] .tess-stepper__btn").last().click();
  await expect(kg).toHaveValue("42.5");
  // buttons are ≥ 44px touch targets via ::after
  const hit = await page.locator("#number tess-stepper .tess-stepper__btn").first().evaluate((b) => { const a = getComputedStyle(b, "::after"); return b.offsetHeight - parseFloat(a.top) - parseFloat(a.bottom); });
  expect(hit).toBeGreaterThanOrEqual(44);
});

test("stepper: press and hold repeats", async ({ page }) => {
  await page.goto("/components#number");
  const st = page.locator("#number tess-stepper[unit]");
  const inc = st.locator(".tess-stepper__btn").last();
  const before = Number(await st.locator("input").inputValue());
  const b = await inc.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  const after = Number(await st.locator("input").inputValue());
  expect(after - before).toBeGreaterThanOrEqual(2.5 * 4);
});

test("money: groups as you type, keeps the caret, posts the plain number, parses pastes", async ({ page }) => {
  await page.goto("/components#number");
  const m = page.locator('#number input[data-tess-money]');
  await expect(m).toHaveValue("15,000,000");
  // the name moved to a hidden input with the raw value
  await expect(page.locator('#number input[type="hidden"][name="budget"]')).toHaveValue("15000000");
  await m.fill("");
  await m.pressSequentially("1234567");
  await expect(m).toHaveValue("1,234,567");
  await expect(page.locator("#budget-raw")).toHaveText("1234567");
  // caret: put it after "1,2" and type 9 → "12,934,567", caret stays right after the 9
  await m.evaluate((el) => el.setSelectionRange(3, 3));
  await page.keyboard.type("9");
  await expect(m).toHaveValue("12,934,567");
  expect(await m.evaluate((el) => el.value.slice(0, el.selectionStart))).toBe("12,9");
  // backspace over a digit keeps the number whole
  await page.keyboard.press("Backspace");
  await expect(m).toHaveValue("1,234,567");
  // Vietnamese grouping + decimals + paste
  const r = await page.evaluate(() => {
    document.documentElement.lang = "vi";
    const i = document.createElement("input");
    document.body.append(i);
    const api = Tessera.money(i, { decimals: 2, submitRaw: false });
    api.set(1234567.5);
    const a = i.value;
    i.focus(); i.value = "1.234.567 ₫"; i.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", bubbles: true }));
    const b = [i.value, api.value];
    i.value = "12.50"; i.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", bubbles: true }));
    const c = [i.value, api.value];
    // typing: deleting a digit from "1.234" must not turn into a decimal
    api.set(1234); i.value = "1.23"; i.dispatchEvent(new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true }));
    const d = [i.value, api.value];
    document.documentElement.lang = "en";
    return { a, b, c, d };
  });
  expect(r.a).toBe("1.234.567,5");
  expect(r.b).toEqual(["1.234.567", 1234567]);
  expect(r.c).toEqual(["12,50", 12.5]);
  expect(r.d).toEqual(["123", 123]);
  // a leading "-" only counts with signed
  const neg = await page.evaluate(() => {
    const mk = (o) => { const i = document.createElement("input"); document.body.append(i); const a = Tessera.money(i, { submitRaw: false, ...o }); i.value = "-1500"; i.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "0", bubbles: true })); return [i.value, a.value]; };
    return { plain: mk({}), signed: mk({ signed: true }) };
  });
  expect(neg.plain).toEqual(["1,500", 1500]);
  expect(neg.signed).toEqual(["-1,500", -1500]);
});

test("pin: paste fills every cell and fires complete; error shakes and clears", async ({ page }) => {
  await page.goto("/components#number");
  const pin = page.locator("#demo-pin");
  const input = pin.locator("input");
  await expect(input).toHaveAttribute("autocomplete", "one-time-code");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await pin.evaluate((el) => el.addEventListener("complete", (e) => { window.__pin = e.detail.value; }, { once: true }));
  await input.focus();
  await page.keyboard.insertText("12 34-56");
  await expect.poll(() => page.evaluate(() => window.__pin)).toBe("123456");
  await expect(pin.locator(".tess-pin__cell").nth(5)).toHaveText("6");
  await expect(page.locator(".tess-toast")).toContainText("Code accepted");
  // wrong code → error() clears and marks invalid
  await pin.evaluate((el) => el.clear());
  await input.focus();
  await page.keyboard.type("999999");
  await expect(pin).toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  // letters are dropped in digits mode
  await page.keyboard.type("1a2");
  await expect(input).toHaveValue("12");
});

test("menu: opens next to its button inside the viewport (sheet on phones), keyboard, value, focus returns", async ({ page }, info) => {
  await page.goto("/components#menu");
  await page.evaluate(() => document.fonts.ready);
  const btn = page.getByRole("button", { name: "More actions" });
  await btn.click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  if (phone(info)) {
    // Phones: a bottom sheet; focus stays on its title (read by screen readers), no item looks pre-selected
    await expect(page.locator("dialog.tess-sheet .tess-menu--sheet")).toBeVisible();
    await page.getByRole("menuitem", { name: "Share" }).click();
    await expect(page.locator(".tess-toast")).toContainText("Selected: share");
    await expect(menu).toHaveCount(0, { timeout: 2000 });
    return;
  } else {
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    const mb = await menu.boundingBox(), bb = await btn.boundingBox();
    const vw = page.viewportSize().width;
    expect(mb.x).toBeGreaterThanOrEqual(8);
    expect(mb.x + mb.width).toBeLessThanOrEqual(vw - 7);
    expect(Math.abs(mb.y - (bb.y + bb.height)) < 12 || Math.abs(mb.y + mb.height - bb.y) < 12, "next to the button").toBe(true);
    await page.waitForTimeout(200);
    await expect(menu).toHaveScreenshot("menu-open.png");
  }
  // ↓ ↓ skips nothing enabled; End lands on Delete (the disabled Archive is skipped)
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeFocused();
  await page.keyboard.press("ArrowDown");   // wraps
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeFocused();
  await page.keyboard.press("d");           // typeahead
  await expect(menu.getByRole("menuitem", { name: "Duplicate" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0, { timeout: 2000 });
  await expect(btn).toBeFocused();
  await expect(btn).toHaveAttribute("aria-expanded", "false");
  // choosing resolves the promise with the value
  const v = await page.evaluate(async () => {
    const b = document.querySelector('[aria-label="More actions"]');
    const p = Tessera.menu(b, [{ label: "One", value: 1 }, { label: "Two", value: 2 }]);
    await new Promise((r) => setTimeout(r, 50));
    [...document.querySelectorAll(".tess-menu__item")].find((x) => x.textContent === "Two").click();
    return p;
  });
  expect(v).toBe(2);
});

test("menu: checked items, headings, toggle closes, click outside closes", async ({ page }, info) => {
  await page.goto("/components#menu");
  const btn = page.locator("#menu .tess-btn--secondary");
  await btn.click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitemcheckbox", { name: "Household budget" })).toHaveAttribute("aria-checked", "true");
  await expect(menu.locator(".tess-menu__heading")).toHaveText(["Family", "Work"]);
  if (phone(info)) {
    await page.keyboard.press("Escape");
  } else {
    await btn.click();   // same button again → closed, not reopened
  }
  await expect(menu).toHaveCount(0, { timeout: 2000 });
  if (!phone(info)) {
    await btn.click();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(page.getByRole("menu")).toHaveCount(0, { timeout: 2000 });
  }
});

test("menu: context menu by right-click opens at the pointer and stays on screen", async ({ page }, info) => {
  test.skip(phone(info), "right-click is a desktop interaction; long-press is covered below");
  await page.goto("/components#menu");
  const area = page.locator("#ctx-demo");
  const b = await area.boundingBox();
  await page.mouse.click(b.x + 10, b.y + 10, { button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const mb = await menu.boundingBox();
  expect(Math.abs(mb.x - (b.x + 10))).toBeLessThan(4);
  // near the right edge it flips back inside the window
  await page.keyboard.press("Escape");
  await page.evaluate(() => { Tessera.menu(null, [{ label: "A wide enough item label", value: 1 }], { at: { x: innerWidth - 4, y: innerHeight - 4 } }); });
  const m2 = await page.getByRole("menu").boundingBox();
  expect(m2.x + m2.width).toBeLessThanOrEqual(page.viewportSize().width - 7);
  expect(m2.y + m2.height).toBeLessThanOrEqual(page.viewportSize().height - 7);
});

test("menu: long-press on touch opens the context menu", async ({ browser }, info) => {
  test.skip(!phone(info), "touch");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("http://127.0.0.1:4179/components#menu");
  const area = page.locator("#ctx-demo");
  await area.scrollIntoViewIfNeeded();
  const b = await area.boundingBox();
  const cdp = await ctx.newCDPSession(page);
  const pt = [{ x: b.x + 20, y: b.y + 20 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
  await page.waitForTimeout(650);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator("dialog.tess-sheet .tess-menu--sheet")).toBeVisible();
  await ctx.close();
});

test("menu inside an open sheet still works (top layer)", async ({ page }, info) => {
  test.skip(phone(info), "on phones the menu itself is a sheet");
  await page.goto("/components#menu");
  await page.evaluate(() => {
    const s = Tessera.sheet({ title: "Edit", side: true, content: '<button class="tess-btn" id="in-sheet">Options</button>' });
    document.getElementById("in-sheet").onclick = (e) => Tessera.menu(e.currentTarget, [{ label: "Rename", value: "r" }]).then((v) => { window.__inSheet = v; });
    return s;
  });
  await page.waitForTimeout(400);
  await page.locator("#in-sheet").click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect.poll(() => page.evaluate(() => window.__inSheet)).toBe("r");
});
