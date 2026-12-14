import { test, expect } from "@playwright/test";

const SECTIONS = ["button", "list", "card", "field", "switch", "segmented", "badge", "meter", "banner", "empty", "avatar", "tiles", "code", "copy"];

test("thành phần", async ({ page }) => {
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

test("sheet mở", async ({ page }) => {
  await page.goto("/components#sheet");
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: "Mở sheet (khai báo)" }).click();
  const panel = page.locator("#demo-sheet .tess-sheet__panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(450);
  await expect(panel).toHaveScreenshot("sheet.png");
  await page.keyboard.press("Escape");
  await expect(page.locator("#demo-sheet dialog")).not.toHaveAttribute("open", "", { timeout: 2000 });
});

test("hộp thoại xác nhận trả kết quả", async ({ page }) => {
  await page.goto("/components#dialog");
  await page.evaluate(() => document.fonts.ready);
  const p = page.evaluate(() => Tessera.confirm({ title: "Huỷ gói đang chạy?", text: "Người này về gói miễn phí ngay.", confirmLabel: "Huỷ gói", tone: "danger" }));
  const panel = page.locator(".tess-dialog__panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(300);
  await expect(panel).toHaveScreenshot("confirm.png");
  await page.locator(".tess-dialog").getByRole("button", { name: "Huỷ gói", exact: true }).click();
  expect(await p).toBe(true);
});

test("prompt kiểm tra dữ liệu", async ({ page }) => {
  await page.goto("/components");
  const p = page.evaluate(() => Tessera.prompt({ title: "Số", required: true, validate: (v) => (/^\d+$/.test(v) ? "" : "Chỉ nhập số") }));
  await page.locator(".tess-dialog input").fill("abc");
  await page.keyboard.press("Enter");
  await expect(page.locator(".tess-dialog .tess-field__error")).toHaveText("Chỉ nhập số");
  await page.locator(".tess-dialog input").fill("42");
  await page.keyboard.press("Enter");
  expect(await p).toBe("42");
});

test("segmented: bàn phím + sự kiện", async ({ page }) => {
  await page.goto("/components#segmented");
  const seg = page.locator("#segmented tess-segmented").first();
  await page.evaluate(() => document.querySelector("#segmented tess-segmented").addEventListener("change", (e) => (window.__seg = e.detail.value), { once: true }));
  await seg.locator("button").first().focus();
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => window.__seg)).toBe("7d");
  await expect(seg.locator('button[value="7d"]')).toHaveAttribute("aria-pressed", "true");
});

test("mẫu khung app", async ({ page }) => {
  await page.goto("/patterns");
  await page.evaluate(() => document.fonts.ready);
  const phone = page.locator(".phone").first();
  await phone.scrollIntoViewIfNeeded();
  await expect(phone).toHaveScreenshot("shell.png");
});

test("không tràn ngang", async ({ page }) => {
  for (const path of ["/", "/start", "/tokens", "/components", "/patterns", "/themes", "/changelog"]) {
    await page.goto(path);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, path).toBeLessThanOrEqual(0);
  }
});
