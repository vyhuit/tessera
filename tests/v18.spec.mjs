// 1.8.0: SSR-safe <tess-icon>, menu closable from code, async (busy) sheet actions and dialogs, React sheet adapter.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const read = (p) => readFileSync(join(root, p), "utf8");
const TESSERA_JS = read("dist/tessera.js");
const TESSERA_CSS = read("dist/tessera.css");
let React = null, renderToString = null, ts = null;
try { React = require("react"); ({ renderToString } = require("react-dom/server")); } catch { /* dev deps missing */ }
try { ts = require("typescript"); } catch { /* dev deps missing */ }
const umd = (p) => read(`node_modules/${p}`);
const desktopOnly = (info) => test.skip(info.project.name !== "desktop-light", "behaviour only; one project is enough");

// Names of role=img nodes in Chromium's real accessibility tree. ElementInternals roles are not attributes, so
// Playwright's getByRole (computed from the DOM) does not see them; the browser (and screen readers) do.
async function axImages(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  return nodes.filter((n) => !n.ignored && n.role?.value === "image").map((n) => n.name?.value);
}

// A page with server HTML, then tessera.js, then (optionally) scripts that hydrate. Served from the test server origin.
async function serverPage(page, body, after = "") {
  await page.route("**/__ssr", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${TESSERA_CSS}</style></head><body>${body}<script>${TESSERA_JS}</script>${after}</body></html>` }));
  await page.goto("/__ssr");
}

test.describe("<tess-icon> and server rendering", () => {
  test("React 18 SSR + hydrateRoot after tessera.js: no hydration errors or warnings", async ({ page }, info) => {
    desktopOnly(info);
    test.skip(!React, "react/react-dom dev dependencies not installed");
    const APP = `(React) => function App() {
      const [n, setN] = React.useState(0);
      return React.createElement("main", null,
        React.createElement("button", { className: "tess-btn", id: "add", onClick: () => setN(n + 1) }, React.createElement("tess-icon", { name: "plus" }), "Add ", n),
        React.createElement("p", null, React.createElement("tess-icon", { name: "alert", label: "Warning" }), " text"),
        React.createElement("tess-icon", { name: "search", class: "x", style: { width: 40, height: 40 } }));
    }`;
    const App = new Function("return " + APP)()(React);
    const ssr = renderToString(React.createElement(App));
    const logs = [];
    page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !m.text().startsWith("Failed to load resource")) logs.push(m.text()); });
    page.on("pageerror", (e) => logs.push(e.message));
    await serverPage(page, `<div id="root">${ssr}</div>`, `<script>${umd("react/umd/react.development.js")}</script><script>${umd("react-dom/umd/react-dom.development.js")}</script>
      <script>window.__before = document.getElementById("root").innerHTML;
      ReactDOM.hydrateRoot(document.getElementById("root"), React.createElement((${APP})(React)), { onRecoverableError: (e) => console.error("recoverable: " + e.message) });</script>`);
    await page.locator("#add").click();
    await expect(page.locator("#add")).toHaveText("Add 1");
    expect(await page.evaluate(() => window.__before), "tessera.js left the server HTML alone").toBe(ssr);
    expect(logs).toEqual([]);
    // still drawn, sized by the host box, accessible through ElementInternals
    expect(await page.evaluate(() => { const i = document.querySelector("tess-icon.x"); const r = i.shadowRoot.querySelector("svg").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })).toEqual([40, 40]);
    expect(await axImages(page)).toEqual(["Warning"]);
  });

  test("server HTML with <tess-icon> keeps its light DOM and attributes after tessera.js runs", async ({ page }, info) => {
    desktopOnly(info);
    const html = `<div id="r"><button class="tess-btn"><tess-icon name="plus"></tess-icon>Add</button><tess-icon name="alert" label="Careful"></tess-icon><tess-icon name="nope"></tess-icon></div>`;
    await serverPage(page, html);
    expect(await page.evaluate(() => document.getElementById("r").outerHTML)).toBe(html);
    const info2 = await page.evaluate(() => [...document.querySelectorAll("tess-icon")].map((i) => [!!i.shadowRoot, i.shadowRoot?.querySelector("svg")?.getAttribute("part") ?? null]));
    expect(info2).toEqual([[true, "svg"], [true, "svg"], [true, null]]);
    // button icon keeps the 18px rule on the host; changing name redraws, still no attributes added
    expect(await page.evaluate(() => { const r = document.querySelector(".tess-btn tess-icon").shadowRoot.firstElementChild.getBoundingClientRect(); return Math.round(r.width); })).toBe(18);
    await page.evaluate(() => document.querySelector(".tess-btn tess-icon").setAttribute("name", "minus"));
    expect(await page.evaluate(() => document.querySelector(".tess-btn tess-icon").shadowRoot.innerHTML)).toContain("M5 12h14");
    expect(await page.evaluate(() => document.querySelector(".tess-btn tess-icon").getAttributeNames())).toEqual(["name"]);
    // a11y: the unlabelled icon in the button adds nothing to its name; the labelled one is an image
    await expect(page.getByRole("button", { name: "Add", exact: true })).toHaveCount(1);
    expect(await axImages(page), "only the labelled icon is an image in the accessibility tree").toEqual(["Careful"]);
  });

  test("icons.json matches Tessera.icon()", async ({ page }, info) => {
    desktopOnly(info);
    const json = JSON.parse(read("dist/icons.json"));
    await serverPage(page, "");
    const live = await page.evaluate(() => Object.fromEntries(Tessera.icons.map((n) => [n, Tessera.icon(n)])));
    expect(json).toEqual(live);
  });
});

test.describe("menu closable from code", () => {
  test("AbortSignal and .close() resolve null; focus returns to the anchor only from inside the menu", async ({ page }, info) => {
    test.skip(!["desktop-light", "phone-light"].includes(info.project.name), "desktop popover + phone sheet");
    await page.goto("/components#menu");
    const btn = page.getByRole("button", { name: "More actions" });
    await btn.focus();
    await page.evaluate(() => {
      window.__ac = new AbortController();
      window.__m = Tessera.menu(document.querySelector('[aria-label="More actions"]'), [{ label: "Edit", value: "edit" }, { label: "Copy", value: "copy" }], { signal: window.__ac.signal });
      window.__m.then((v) => { window.__v = v; });
    });
    if (info.project.name === "desktop-light") await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    else { await expect(page.getByRole("menuitem", { name: "Edit" })).toBeVisible(); await page.getByRole("menuitem", { name: "Edit" }).focus(); }
    await page.evaluate(() => window.__ac.abort());
    await expect.poll(() => page.evaluate(() => window.__v)).toBe(null);
    await expect(page.getByRole("menuitem", { name: "Edit" })).toHaveCount(0, { timeout: 2000 });
    await expect(btn).toBeFocused();
    await expect(btn).toHaveAttribute("aria-expanded", "false");
    // .close() while focus is elsewhere (desktop: a phone menu is a modal sheet, nothing else is focusable): no focus theft
    if (info.project.name === "desktop-light") {
    await page.evaluate(() => {
      window.__v = "x";
      window.__m = Tessera.menu(document.querySelector('[aria-label="More actions"]'), [{ label: "Edit", value: "edit" }]);
      window.__m.then((v) => { window.__v = v; });
      const i = document.createElement("input"); i.id = "elsewhere"; document.body.append(i); i.focus();
    });
    await page.evaluate(() => window.__m.close());
    await expect.poll(() => page.evaluate(() => window.__v)).toBe(null);
    await expect(page.locator("#elsewhere")).toBeFocused();
    await page.evaluate(() => { document.getElementById("elsewhere").remove(); document.querySelector('[aria-label="More actions"]').scrollIntoView({ block: "center" }); });
    }
    // already-aborted signal: never opens
    expect(await page.evaluate(async () => { const ac = new AbortController(); ac.abort(); const m = Tessera.menu(null, [{ label: "A" }], { signal: ac.signal }); return [await m, typeof m.close, document.querySelectorAll(".tess-menu").length]; })).toEqual([null, "function", 0]);
    // the old Promise usage still works: pick an item
    await page.evaluate(() => { window.__p = Tessera.menu(document.querySelector('[aria-label="More actions"]'), [{ label: "Edit", value: "edit" }]); });
    await page.getByRole("menuitem", { name: "Edit" }).click();
    expect(await page.evaluate(() => window.__p)).toBe("edit");
  });

  test("contextMenu: detach.close() and signal", async ({ page }, info) => {
    desktopOnly(info);
    await page.goto("/components#menu");
    await page.evaluate(() => {
      const el = Object.assign(document.createElement("div"), { id: "ctx2", textContent: "ctx" });
      el.style.cssText = "position:fixed;top:300px;left:300px;width:100px;height:60px";
      document.body.append(el);
      window.__ac = new AbortController();
      window.__sel = [];
      window.__d = Tessera.contextMenu(el, [{ label: "Open", value: "open" }], { signal: window.__ac.signal, onSelect: (v) => window.__sel.push(v) });
    });
    await page.locator("#ctx2").click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Open" })).toBeVisible();
    await page.evaluate(() => window.__d.close());
    await expect(page.getByRole("menuitem", { name: "Open" })).toHaveCount(0, { timeout: 2000 });
    expect(await page.evaluate(() => window.__sel)).toEqual([null]);
    await page.locator("#ctx2").click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Open" })).toBeVisible();
    await page.evaluate(() => window.__ac.abort());   // closes and detaches
    await expect(page.getByRole("menuitem", { name: "Open" })).toHaveCount(0, { timeout: 2000 });
    await page.locator("#ctx2").click({ button: "right" });
    await page.waitForTimeout(200);
    await expect(page.locator(".tess-menu")).toHaveCount(0);
  });
});

test.describe("async sheet actions (busy)", () => {
  test.beforeEach(async ({ page }, info) => { desktopOnly(info); await page.goto("/components#sheet"); });
  const bar = (page) => page.locator("dialog.tess-sheet[open] .tess-sheet__bar");

  test("slow save: everything locked + spinner, Esc ignored, then closes with the value", async ({ page }) => {
    await page.evaluate(() => {
      window.__calls = 0;
      window.__s = Tessera.sheet({ title: "T", busy: true, content: "<p>x</p>", actions: [
        { label: "Other", onClick: () => { window.__other = true; } },
        { label: "Save", onClick: () => { window.__calls++; return new Promise((r) => { window.__ok = r; }); } },
      ] });
      window.__s.closed.then((v) => { window.__closed = v; });
    });
    const save = bar(page).getByRole("button", { name: "Save" });
    await save.click();
    await expect(save).toHaveClass(/is-busy/);
    await expect(save).toHaveAttribute("aria-busy", "true");
    await expect(bar(page).getByRole("button", { name: "Other" })).toBeDisabled();
    await expect(bar(page).getByRole("button", { name: "Close" })).toBeDisabled();
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => window.__s.el.open && window.__s.busy)).toBe(true);
    await page.evaluate(() => window.__ok("saved"));
    await expect.poll(() => page.evaluate(() => window.__closed)).toBe("saved");
    expect(await page.evaluate(() => window.__calls)).toBe(1);
  });

  test("double-click runs the action once", async ({ page }) => {
    await page.evaluate(() => {
      window.__calls = 0;
      window.__s = Tessera.sheet({ title: "T", content: "<p>x</p>", actions: [{ label: "Save", busy: true, onClick: () => { window.__calls++; return new Promise((r) => setTimeout(() => r({ keepOpen: true }), 300)); } }] });
    });
    await bar(page).getByRole("button", { name: "Save" }).dblclick();
    await page.evaluate(() => { const b = [...window.__s.endEl.querySelectorAll("button")].pop(); b.click(); b.click(); });
    await expect(bar(page).getByRole("button", { name: "Save" })).not.toHaveClass(/is-busy/, { timeout: 3000 });
    expect(await page.evaluate(() => window.__calls)).toBe(1);
  });

  test("failing save: stays open, error shown, buttons enabled again, next try clears it", async ({ page }) => {
    await page.locator("#async-fail").click();
    const save = bar(page).getByRole("button", { name: "Save" });
    await save.click();
    const err = page.locator("dialog.tess-sheet[open] .tess-sheet__error");
    await expect(err).toBeVisible({ timeout: 3000 });
    await expect(err).toHaveAttribute("role", "alert");
    await expect(err).toContainText("The server is offline");
    await expect(save).toBeEnabled();
    await expect(save).not.toHaveClass(/is-busy/);
    await expect(bar(page).getByRole("button", { name: "Close" })).toBeEnabled();
    await save.click();
    await expect(err).toBeHidden();
    // a thrown non-Error falls back to the generic string
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "U", busy: true, actions: [{ label: "Go", onClick: () => { throw null; } }] }); });
    await page.locator("dialog.tess-sheet[open]").last().getByRole("button", { name: "Go" }).click();
    await expect(page.locator("dialog.tess-sheet[open]").last().locator(".tess-sheet__error")).toHaveText("Something went wrong. Try again.");
  });

  test("keep-open save: resolves to { keepOpen: true } or false → sheet stays open", async ({ page }) => {
    await page.locator("#async-keep").click();
    const save = bar(page).getByRole("button", { name: "Save" });
    await save.click();
    await expect(save).toHaveClass(/is-busy/);
    await expect(save).not.toHaveClass(/is-busy/, { timeout: 3000 });
    await expect(page.locator("dialog.tess-sheet[open]")).toHaveCount(1);
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "F", busy: true, actions: [{ label: "No", onClick: async () => false }] }); });
    await page.locator("dialog.tess-sheet[open]").last().getByRole("button", { name: "No" }).click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__s.el.open)).toBe(true);
  });

  test("backward compatible: without busy a returned Promise is ignored; sh.close() inside a busy action works", async ({ page }) => {
    await page.evaluate(() => {
      window.__s = Tessera.sheet({ title: "Old", actions: [{ label: "Check", onClick: async () => { await new Promise((r) => setTimeout(r, 100)); return "truthy"; } }] });
    });
    const check = bar(page).getByRole("button", { name: "Check" });
    await check.click();
    await expect(check).not.toHaveClass(/is-busy/);
    await expect(check).toBeEnabled();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__s.el.open)).toBe(true);
    await page.evaluate(() => window.__s.close());
    await expect(page.locator("dialog.tess-sheet[open]")).toHaveCount(0, { timeout: 2000 });
    // reel-style: close first, keep working, then resolve → no error, no second close
    await page.evaluate(() => {
      window.__errs = [];
      addEventListener("unhandledrejection", (e) => window.__errs.push(String(e.reason)));
      window.__s = Tessera.sheet({ title: "Job", busy: true, actions: [{ label: "Draw", onClick: async (sh) => { sh.close(); await new Promise((r) => setTimeout(r, 200)); } }] });
    });
    await bar(page).getByRole("button", { name: "Draw" }).click();
    await expect(page.locator("dialog.tess-sheet[open]")).toHaveCount(0, { timeout: 2000 });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__errs)).toEqual([]);
    // rejected after a code close → toast instead of the (gone) inline error
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "Job", busy: true, actions: [{ label: "Fail", onClick: async (sh) => { sh.close(); await new Promise((r) => setTimeout(r, 400)); throw new Error("Job failed"); } }] }); });
    await bar(page).getByRole("button", { name: "Fail" }).click();
    await expect(page.locator(".tess-toast", { hasText: "Job failed" })).toBeVisible({ timeout: 3000 });
  });

  test("setError() from code", async ({ page }) => {
    await page.evaluate(() => { window.__s = Tessera.sheet({ title: "V", content: "<p>x</p>" }); window.__s.setError("Name is required"); });
    const err = page.locator("dialog.tess-sheet[open] .tess-sheet__error");
    await expect(err).toHaveText("Name is required");
    await page.evaluate(() => window.__s.setError(null));
    await expect(err).toBeHidden();
  });
});

test.describe("async confirm / prompt (onConfirm)", () => {
  test.beforeEach(async ({ page }, info) => { desktopOnly(info); await page.goto("/components#dialog"); });

  test("confirm: busy while onConfirm runs, closes with true; a rejection keeps it open with the message", async ({ page }) => {
    await page.evaluate(() => {
      window.__n = 0;
      window.__r = Tessera.confirm({ title: "Delete?", confirmLabel: "Delete", onConfirm: () => { window.__n++; return new Promise((ok, no) => { window.__ok = ok; window.__no = no; }); } });
    });
    const dlg = page.locator("dialog.tess-dialog");
    const del = dlg.getByRole("button", { name: "Delete" });
    await del.click();
    await expect(del).toHaveClass(/is-busy/);
    await expect(dlg.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await del.click({ force: true });
    await page.evaluate(() => window.__no(new Error("Key is in use")));
    await expect(page.locator(".tess-dialog__error")).toHaveText("Key is in use");
    await expect(dlg.getByRole("button", { name: "Cancel" })).toBeEnabled();
    await del.click();
    await page.evaluate(() => window.__ok());
    expect(await page.evaluate(() => window.__r)).toBe(true);
    expect(await page.evaluate(() => window.__n)).toBe(2);
  });

  test("prompt: onConfirm gets the text; error under the field; resolves with the text", async ({ page }) => {
    await page.evaluate(() => {
      window.__r = Tessera.prompt({ title: "Name", label: "Name", value: "taken", onConfirm: async (v) => { if (v === "taken") throw new Error("Already used"); } });
    });
    await page.locator("dialog.tess-dialog").getByRole("button", { name: "OK" }).click();
    await expect(page.locator(".tess-dialog .tess-field__error")).toHaveText("Already used");
    await expect(page.locator(".tess-dialog input")).toHaveAttribute("aria-invalid", "true");
    await page.locator(".tess-dialog input").fill("fresh");
    await page.locator("dialog.tess-dialog").getByRole("button", { name: "OK" }).click();
    expect(await page.evaluate(() => window.__r)).toBe("fresh");
  });

  test("without onConfirm nothing changed", async ({ page }) => {
    await page.evaluate(() => { window.__r = Tessera.confirm({ title: "Plain" }); });
    await page.locator("dialog.tess-dialog").getByRole("button", { name: "OK" }).click();
    expect(await page.evaluate(() => window.__r)).toBe(true);
    await expect(page.locator(".tess-dialog__error")).toHaveCount(0);
  });
});

test("React TessSheet adapter: portal content, controlled open, onClose, footer, content kept until the exit ends", async ({ page }, info) => {
  desktopOnly(info);
  test.skip(!React || !ts, "react / typescript dev dependencies not installed");
  const js = ts.transpileModule(read("src/adapters/react/TessSheet.tsx"), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errs.push(m.text()); });
  await serverPage(page, `<div id="root"></div>`, `<script>${umd("react/umd/react.development.js")}</script><script>${umd("react-dom/umd/react-dom.development.js")}</script>
    <script>
      const { TessSheet } = ((module, require) => { const exports = module.exports; ${js}
; return module.exports; })({ exports: {} }, (n) => (n === "react" ? React : ReactDOM));
      window.__log = [];
      function Body() { React.useEffect(() => { window.__log.push("mount"); return () => window.__log.push("unmount"); }, []); return React.createElement("p", { id: "inside" }, "Hello"); }
      function App() {
        const [open, setOpen] = React.useState(false);
        const [n, setN] = React.useState(0);
        window.__setOpen = setOpen;
        return React.createElement(React.Fragment, null,
          React.createElement("button", { id: "open", onClick: () => setOpen(true) }, "Open"),
          React.createElement(TessSheet, { open, title: "Edit " + n, onClose: () => { window.__log.push("onClose"); setOpen(false); },
            footer: React.createElement("button", { id: "inc", className: "tess-btn", onClick: () => setN(n + 1) }, "Count " + n) },
            React.createElement(Body)));
      }
      ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(App));
    </script>`);
  await page.locator("#open").click();
  const dlg = page.locator("dialog.tess-sheet[open]");
  await expect(dlg.locator("#inside")).toHaveText("Hello");
  await expect(dlg.locator(".tess-sheet__title")).toHaveText("Edit 0");
  await dlg.locator(".tess-sheet__foot #inc").click();                   // events + state inside the portal
  await expect(dlg.locator(".tess-sheet__title")).toHaveText("Edit 1");
  await expect(dlg.locator("#inc")).toHaveText("Count 1");
  await dlg.getByRole("button", { name: "Close" }).click();             // user close → onClose, then unmount
  await expect(page.locator("dialog.tess-sheet")).toHaveCount(0, { timeout: 2000 });
  await expect.poll(() => page.evaluate(() => [...window.__log].sort())).toEqual(["mount", "onClose", "unmount"]);
  // closing through the prop does not call onClose
  await page.locator("#open").click();
  await expect(page.locator("dialog.tess-sheet[open] #inside")).toBeVisible();
  await page.evaluate(() => window.__setOpen(false));
  await expect(page.locator("dialog.tess-sheet")).toHaveCount(0, { timeout: 2000 });
  await expect.poll(() => page.evaluate(() => window.__log.filter((x) => x === "onClose").length)).toBe(1);
  expect(errs).toEqual([]);
});
