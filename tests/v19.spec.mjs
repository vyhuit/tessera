// 1.9.0: <tess-stepper>, <tess-pin>, <tess-segmented> and <tess-player> are safe in server-rendered pages (TESS-63).
import { test, expect } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const read = (p) => readFileSync(join(root, p), "utf8");
const TESSERA_JS = read("dist/tessera.js");
const TESSERA_CSS = read("dist/tessera.css");
let React = null, renderToString = null;
try { React = require("react"); ({ renderToString } = require("react-dom/server")); } catch { /* dev deps missing */ }
const umd = (p) => read(`node_modules/${p}`);
const desktopOnly = (info) => test.skip(info.project.name !== "desktop-light", "behaviour only; one project is enough");

// Server HTML, then tessera.js (end of body, or in <head> with head: true), then optional scripts.
async function serverPage(page, body, after = "", { head = false } = {}) {
  const js = `<script>${TESSERA_JS}</script>`;
  await page.route("**/__ssr", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${TESSERA_CSS}</style>${head ? js : ""}</head><body>${body}${head ? "" : js}${after}</body></html>` }));
  await page.goto("/__ssr");
}
const collectLogs = (page) => {
  const logs = [];
  page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !m.text().startsWith("Failed to load resource")) logs.push(m.text()); });
  page.on("pageerror", (e) => logs.push(e.message));
  return logs;
};

// The documented server markup (docs/frameworks.md), as plain HTML
const SSR_HTML = `<form id="f">
<tess-stepper unit="kg"><button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Decrease"><tess-icon name="minus"></tess-icon></button><input type="number" inputmode="decimal" name="kg" min="0" max="300" step="2.5" value="40" aria-label="Weight"><span class="tess-stepper__unit" aria-hidden="true">kg</span><button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Increase"><tess-icon name="plus"></tess-icon></button></tess-stepper>
<tess-stepper><button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Decrease" disabled=""><tess-icon name="minus"></tess-icon></button><input type="number" inputmode="numeric" name="sets" min="1" max="10" step="1" value="1" aria-label="Sets"><button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Increase"><tess-icon name="plus"></tess-icon></button></tess-stepper>
<tess-pin length="4"><span class="tess-pin__cell" aria-hidden="true"></span><span class="tess-pin__cell" aria-hidden="true"></span><span class="tess-pin__cell" aria-hidden="true"></span><span class="tess-pin__cell" aria-hidden="true"></span><input type="text" name="code" autocomplete="one-time-code" inputmode="numeric" pattern="\\d{4}" spellcheck="false" autocapitalize="characters" aria-label="Verification code"></tess-pin>
<tess-segmented name="period" value="7d"><button type="button" value="24h" aria-pressed="false">24h</button><button type="button" value="7d" aria-pressed="true">7 days</button><button type="button" value="30d" aria-pressed="false">30 days</button></tess-segmented>
<tess-player id="pl"><div class="tess-player"><button class="tess-icon-btn tess-player__play" type="button" aria-label="Play" disabled=""><tess-icon name="play"></tess-icon></button><span class="tess-player__time tess-player__cur">0:00</span><input class="tess-range tess-range--sm tess-player__seek" type="range" min="0" max="0" step="any" value="0" aria-label="Seek" disabled=""><span class="tess-player__time tess-player__dur">0:00</span><span class="tess-player__extra" hidden=""></span></div></tess-player>
</form>`;

test.describe("server rendering: stepper, pin, segmented, player", () => {
  test("React 18 SSR + hydrateRoot after tessera.js: no hydration errors or warnings; values reach React and the form", async ({ page }, info) => {
    desktopOnly(info);
    test.skip(!React, "react/react-dom dev dependencies not installed");
    // React.createElement throughout: the same source runs in Node (renderToString) and in the page (hydrateRoot)
    const APP = `(React) => function App() {
      const h = React.createElement;
      const [qty, setQty] = React.useState(3);
      const [period, setPeriod] = React.useState("7d");
      const seg = React.useRef(null), pin = React.useRef(null);
      React.useEffect(() => {
        const s = seg.current, p = pin.current;
        const onSeg = (e) => setPeriod(e.detail.value), onPin = (e) => { window.__code = e.detail.value; };
        s.addEventListener("change", onSeg); p.addEventListener("complete", onPin);
        return () => { s.removeEventListener("change", onSeg); p.removeEventListener("complete", onPin); };
      }, []);
      const btn = (dir, disabled) => h("button", { type: "button", className: "tess-stepper__btn", tabIndex: -1, "aria-label": dir < 0 ? "Decrease" : "Increase", disabled },
        h("tess-icon", { name: dir < 0 ? "minus" : "plus" }));
      return h("form", { id: "f", onSubmit: (e) => { e.preventDefault(); window.__fd = [...new FormData(e.currentTarget)]; } },
        h("tess-stepper", { unit: "pcs" },
          btn(-1, qty <= 1),
          h("input", { type: "number", inputMode: "numeric", name: "qty", min: 1, max: 5, step: 1, value: qty, onChange: (e) => setQty(e.target.valueAsNumber), "aria-label": "Quantity" }),
          h("span", { className: "tess-stepper__unit", "aria-hidden": "true" }, "pcs"),
          btn(1, qty >= 5)),
        h("output", { id: "qty" }, String(qty)),
        h("tess-pin", { length: "4", ref: pin },
          [0, 1, 2, 3].map((i) => h("span", { key: i, className: "tess-pin__cell", "aria-hidden": "true" })),
          h("input", { type: "text", name: "code", autoComplete: "one-time-code", inputMode: "numeric", pattern: "\\\\d{4}", spellCheck: false, autoCapitalize: "characters", "aria-label": "Verification code" })),
        h("tess-segmented", { name: "period", value: period, ref: seg, "aria-label": "Period" },
          ["24h", "7d", "30d"].map((v) => h("button", { key: v, type: "button", value: v, "aria-pressed": String(v === period) }, v))),
        h("output", { id: "period" }, period),
        h("tess-player", { id: "pl" },
          h("div", { className: "tess-player" },
            h("button", { className: "tess-icon-btn tess-player__play", type: "button", "aria-label": "Play", disabled: true }, h("tess-icon", { name: "play" })),
            h("span", { className: "tess-player__time tess-player__cur" }, "0:00"),
            h("input", { className: "tess-range tess-range--sm tess-player__seek", type: "range", min: 0, max: 0, step: "any", defaultValue: 0, "aria-label": "Seek", disabled: true }),
            h("span", { className: "tess-player__time tess-player__dur" }, "0:00"),
            h("span", { className: "tess-player__extra" },
              h("button", { className: "tess-icon-btn tess-icon-btn--plain tess-icon-btn--sm", type: "button", "aria-label": "Mute" }, h("tess-icon", { name: "volume" }))))),
        h("button", { className: "tess-btn", id: "go" }, "Send"));
    }`;
    const App = new Function("return " + APP)()(React);
    const ssr = renderToString(React.createElement(App));
    const logs = collectLogs(page);
    await serverPage(page, `<div id="root">${ssr}</div>`, `<script>${umd("react/umd/react.development.js")}</script><script>${umd("react-dom/umd/react-dom.development.js")}</script>
      <script>window.__before = document.getElementById("root").innerHTML;
      ReactDOM.hydrateRoot(document.getElementById("root"), React.createElement((${APP})(React)), { onRecoverableError: (e) => console.error("recoverable: " + e.message) });</script>`);
    await expect.poll(() => page.evaluate(() => !!document.querySelector("#root form")?.[Object.keys(document.querySelector("#root form")).find((k) => k.startsWith("__reactFiber"))])).toBe(true);
    // compare with the server string as the browser parses it (React writes inputMode="…" and <input/>)
    const parsed = await page.evaluate((s) => { const t = document.createElement("template"); t.innerHTML = s; return t.innerHTML; }, ssr);
    expect(await page.evaluate(() => window.__before), "tessera.js left the server HTML alone").toBe(parsed);
    expect(await page.evaluate(() => [...document.querySelectorAll("tess-stepper, tess-pin, tess-segmented, tess-player")].map((e) => e._ready))).toEqual([true, true, true, true]);

    // stepper → React state (controlled input), limits disable the buttons
    const inc = page.locator("tess-stepper .tess-stepper__btn").last();
    await inc.click(); await inc.click();
    await expect(page.locator("#qty")).toHaveText("5");
    await expect(inc).toBeDisabled();
    await expect(page.locator("tess-stepper .tess-stepper__btn")).toHaveCount(2);
    // pin: typing fills cells and fires complete
    await page.locator("tess-pin input").fill("12a34");
    await expect(page.locator("tess-pin .tess-pin__cell").nth(3)).toHaveText("4");
    expect(await page.evaluate(() => window.__code)).toBe("1234");
    // segmented → React state → value attribute → aria-pressed
    await page.locator("tess-segmented button").first().click();
    await expect(page.locator("#period")).toHaveText("24h");
    await expect(page.locator('tess-segmented button[value="24h"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('tess-segmented button[value="7d"]')).toHaveAttribute("aria-pressed", "false");
    // player: the server bar is used as is; manual mode enables it
    await page.evaluate(() => document.getElementById("pl").update({ duration: 65, time: 5 }));
    await expect(page.locator("#pl .tess-player__play")).toBeEnabled();
    await expect(page.locator("#pl .tess-player__dur")).toHaveText("1:05");
    await expect(page.locator("#pl .tess-player__extra")).toBeVisible();
    await page.locator("#pl .tess-player__play").click();
    await expect(page.locator("#pl .tess-player__play")).toHaveAttribute("aria-label", "Pause");
    // the form submits every value
    await page.locator("#go").click();
    await expect.poll(() => page.evaluate(() => window.__fd)).toEqual([["qty", "5"], ["code", "1234"], ["period", "24h"]]);
    expect(logs).toEqual([]);
  });

  test("plain server HTML keeps its light DOM and attributes after tessera.js runs (end of body and in <head>)", async ({ page }, info) => {
    desktopOnly(info);
    for (const head of [false, true]) {
      const logs = collectLogs(page);
      await serverPage(page, `<div id="r">${SSR_HTML}</div>`, "", { head });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await page.evaluate(() => document.getElementById("r").innerHTML), `head: ${head}`).toBe(SSR_HTML);
      expect(await page.evaluate(() => [...document.querySelectorAll("tess-stepper, tess-pin, tess-segmented, tess-player")].map((e) => e._ready)), `head: ${head}`).toEqual([true, true, true, true, true]);
      expect(logs).toEqual([]);
    }
    // behaviour on the server markup
    await page.locator("tess-stepper").first().locator(".tess-stepper__btn").last().click();
    await expect(page.locator('input[name="kg"]')).toHaveValue("42.5");
    const sets = page.locator("tess-stepper").nth(1);
    await sets.locator("input").press("ArrowUp");
    await expect(sets.locator(".tess-stepper__btn").first()).toBeEnabled();
    await page.locator("tess-pin input").focus();
    await expect(page.locator("tess-pin .tess-pin__cell").first()).toHaveClass(/is-active/);
    await page.keyboard.type("98");
    await expect(page.locator("tess-pin .tess-pin__cell.is-filled")).toHaveCount(2);
    await page.locator("tess-segmented button").last().click();
    expect(await page.evaluate(() => document.querySelector("tess-segmented").value)).toBe("30d");
    expect(await page.evaluate(() => [...new FormData(document.getElementById("f"))])).toEqual([["kg", "42.5"], ["sets", "2"], ["code", "98"], ["period", "30d"]]);
    // form reset puts the segmented value back
    await page.evaluate(() => document.getElementById("f").reset());
    expect(await page.evaluate(() => document.querySelector("tess-segmented").value)).toBe("7d");
    await expect(page.locator('tess-segmented button[value="7d"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("server markup renders like the markup the elements build themselves", async ({ page }, info) => {
    test.skip(!["desktop-light", "phone-dark"].includes(info.project.name), "one light + one dark project");
    const built = `<div class="pair" id="built">
      <tess-stepper unit="kg"><input type="number" min="0" max="300" step="2.5" value="40" aria-label="Weight"></tess-stepper>
      <tess-stepper size="sm"><input type="number" min="1" max="10" step="1" value="1" aria-label="Sets"></tess-stepper>
      <tess-stepper size="lg"><input type="number" min="0.5" max="20" step="0.5" value="1.5" aria-label="Portions"></tess-stepper>
      <tess-pin length="4"></tess-pin>
      <tess-segmented value="7d"><button value="24h">24h</button><button value="7d">7 days</button></tess-segmented>
      <tess-player></tess-player></div>`;
    const btn = (d, dis = false) => `<button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="${d < 0 ? "Decrease" : "Increase"}"${dis ? " disabled" : ""}><tess-icon name="${d < 0 ? "minus" : "plus"}"></tess-icon></button>`;
    const server = `<div class="pair" id="server">
      <tess-stepper unit="kg">${btn(-1)}<input type="number" inputmode="decimal" min="0" max="300" step="2.5" value="40" aria-label="Weight"><span class="tess-stepper__unit" aria-hidden="true">kg</span>${btn(1)}</tess-stepper>
      <tess-stepper size="sm">${btn(-1, true)}<input type="number" inputmode="numeric" min="1" max="10" step="1" value="1" aria-label="Sets">${btn(1)}</tess-stepper>
      <tess-stepper size="lg">${btn(-1)}<input type="number" inputmode="decimal" min="0.5" max="20" step="0.5" value="1.5" aria-label="Portions">${btn(1)}</tess-stepper>
      <tess-pin length="4">${'<span class="tess-pin__cell" aria-hidden="true"></span>'.repeat(4)}<input type="text" autocomplete="one-time-code" inputmode="numeric" pattern="\\d{4}" spellcheck="false" autocapitalize="characters" aria-label="Verification code"></tess-pin>
      <tess-segmented value="7d"><button type="button" value="24h" aria-pressed="false">24h</button><button type="button" value="7d" aria-pressed="true">7 days</button></tess-segmented>
      <tess-player><div class="tess-player"><button class="tess-icon-btn tess-player__play" type="button" aria-label="Play" disabled><tess-icon name="play"></tess-icon></button><span class="tess-player__time tess-player__cur">0:00</span><input class="tess-range tess-range--sm tess-player__seek" type="range" min="0" max="0" step="any" value="0" aria-label="Seek" disabled><span class="tess-player__time tess-player__dur">0:00</span><span class="tess-player__extra" hidden></span></div></tess-player></div>`;
    await serverPage(page, `<style>body{margin:0;padding:16px;background:var(--tess-color-bg)}.pair{display:grid;gap:12px;justify-items:start;width:340px;padding:8px}</style>${built}${server}`);
    await page.evaluate(() => document.fonts.ready);
    const a = await page.locator("#built").screenshot({ animations: "disabled" });
    const b = await page.locator("#server").screenshot({ animations: "disabled" });
    // Same size, and no pixel differs by more than 8/255 in a channel (box-shadow edges vary by ±1 between paints)
    const diff = await page.evaluate(async ([x, y]) => {
      const load = async (b64) => { const i = new Image(); i.src = "data:image/png;base64," + b64; await i.decode(); return i; };
      const [p, q] = [await load(x), await load(y)];
      if (p.width !== q.width || p.height !== q.height) return { size: [p.width, p.height, q.width, q.height] };
      const px = (img) => { const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
      const [d1, d2] = [px(p), px(q)];
      let bad = 0;
      for (let i = 0; i < d1.length; i++) if (Math.abs(d1[i] - d2[i]) > 8) bad++;
      return { bad };
    }, [a.toString("base64"), b.toString("base64")]);
    if (diff.bad !== 0) { writeFileSync(info.outputPath("built.png"), a); writeFileSync(info.outputPath("server.png"), b); }
    expect(diff, "server markup and built markup look the same").toEqual({ bad: 0 });
  });

  test("old markup still works: hub app usage unchanged", async ({ page }, info) => {
    desktopOnly(info);
    // hub-billing / llm-proxy: value + class on the host, buttons without type/aria-pressed, read through .value
    // phim: <tess-player for> next to an <audio>, segmented read through .value / getAttribute("value")
    await serverPage(page, `<form id="f"><tess-segmented id="g" class="tess-seg--block" value="3"><button value="1">1</button><button value="3">3</button></tess-segmented>
      <tess-segmented id="n"><button value="a">A</button><button value="b" aria-pressed="true">B</button></tess-segmented>
      <audio id="au"></audio><tess-player for="au"></tess-player>
      <tess-pin length="6" name="otp"></tess-pin>
      <tess-stepper><input type="number" name="q" min="0" max="3" value="3" aria-label="Q"></tess-stepper></form>`);
    expect(await page.evaluate(() => [...document.querySelectorAll("#g button")].map((b) => [b.type, b.getAttribute("aria-pressed")]))).toEqual([["button", "false"], ["button", "true"]]);
    expect(await page.evaluate(() => [document.getElementById("g").value, document.getElementById("n").value, document.getElementById("n").getAttribute("value")])).toEqual(["3", "b", null]);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("g")).display)).toBe("flex");
    await page.locator("#g button").first().click();
    expect(await page.evaluate(() => [document.getElementById("g").value, document.getElementById("g").getAttribute("value")])).toEqual(["1", "1"]);
    // player builds its bar and binds the <audio>
    await expect(page.locator("tess-player .tess-player__play")).toHaveAttribute("aria-label", "Play");
    await expect(page.locator("tess-player .tess-player__play")).toBeDisabled();
    expect(await page.evaluate(() => document.querySelector("tess-player").media === document.getElementById("au"))).toBe(true);
    // pin and stepper build their parts; the pin input takes the name
    await expect(page.locator("tess-pin .tess-pin__cell")).toHaveCount(6);
    await expect(page.locator('tess-pin input[name="otp"]')).toHaveCount(1);
    await expect(page.locator("tess-stepper .tess-stepper__btn")).toHaveCount(2);
    await expect(page.locator("tess-stepper .tess-stepper__btn").last()).toBeDisabled();
    await expect(page.locator("tess-stepper input")).toHaveAttribute("inputmode", "numeric");
    // a segmented without name is not submitted
    expect(await page.evaluate(() => [...new FormData(document.getElementById("f"))].map(([k]) => k))).toEqual(["otp", "q"]);
  });
});
