#!/usr/bin/env node
// Pre-release quality checks (no browser needed):
//  1. Token contrast meets WCAG 2.1 AA (text 4.5:1, large text / UI parts 3:1) in both light and dark
//  2. dist/ matches the source (built) and the JS parses
//  3. No hard-coded colours in component CSS (every colour goes through a token) — except an allow-list
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(readFileSync(join(root, "src/tokens/tokens.json"), "utf8"));
const C = tokens.color;
let fail = 0;
const ok = (m) => console.log("  ✓ " + m);
const bad = (m) => { fail++; console.log("  ✗ " + m); };

// ── 1. contrast ──
function rgb(s) {
  s = s.trim();
  if (s.startsWith("#")) { const h = s.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const m = s.match(/rgba?\(([^)]+)\)/); const p = m[1].split(",").map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
}
const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])).concat(1);
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const PAIRS = [
  // [text, background, minimum]
  ["ink", "canvas", 4.5], ["ink", "surface", 4.5], ["ink-2", "canvas", 4.5], ["ink-2", "surface", 4.5], ["ink-2", "surface-2", 4.5],
  ["ink-3", "surface", 4.5], ["ink-3", "canvas", 4.5],
  ["accent", "surface", 4.5], ["accent", "canvas", 4.5], ["accent-ink", "accent", 4.5],
  ["ok", "surface", 4.5], ["warn", "surface", 4.5], ["bad", "surface", 4.5], ["info", "surface", 4.5],
  ["toast-ink", "toast", 4.5], ["stage-ink", "stage", 4.5],
];
console.log("Contrast (WCAG AA):");
for (const mode of ["light", "dark"]) {
  for (const [fg, bg, min] of PAIRS) {
    const b = rgb(C[bg].$value[mode]);
    const r = ratio(over(rgb(C[fg].$value[mode]), b), b);
    (r >= min ? ok : bad)(`${mode.padEnd(5)} ${fg} / ${bg}: ${r.toFixed(2)} (needs ${min})`);
  }
}

// style presets: merge overrides over base colours and check the same pairs
const STYLES = JSON.parse(readFileSync(join(root, "src/tokens/styles.json"), "utf8"));
for (const [name, ov] of Object.entries(STYLES).filter(([k]) => !k.startsWith("$"))) {
  const col = (k) => (ov[`color-${k}`] || C[k].$value);
  let worst = Infinity, failed = [];
  for (const mode of ["light", "dark"]) for (const [fg, bg, min] of PAIRS) {
    const b = rgb(col(bg)[mode]);
    const r = ratio(over(rgb(col(fg)[mode]), b), b);
    worst = Math.min(worst, r / min);
    if (r < min) failed.push(`${mode} ${fg}/${bg} ${r.toFixed(2)} < ${min}`);
  }
  failed.length ? failed.forEach((f) => bad(`style ${name}: ${f}`)) : ok(`style ${name}: all ${PAIRS.length * 2} pairs pass`);
}

// ── 2. dist + JS ──
console.log("dist:");
try { execFileSync(process.execPath, ["--check", join(root, "dist/tessera.js")]); ok("tessera.js parses"); } catch (e) { bad("tessera.js syntax error: " + e.message); }
const css = readFileSync(join(root, "dist/tessera.css"), "utf8");
const ver = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
(css.includes(`Tessera ${ver} `) ? ok : bad)(`dist matches version ${ver}`);
const opens = (css.match(/{/g) || []).length, closes = (css.match(/}/g) || []).length;
(opens === closes ? ok : bad)(`CSS braces balanced (${opens})`);

// ── 3. no hard-coded colours in components ──
console.log("Tokens are the law:");
const ALLOW = /#fff\b|#000\b|%23|rgba\(0, 0, 0|rgba\(255, 255, 255/; // pure white/black (switch knob, shadows), data URIs
for (const f of ["layout.css", "components.css", "forms.css", "chrome.css", "app.css", "media.css", "overlays.css"]) {
  const lines = readFileSync(join(root, "src/css", f), "utf8").split("\n");
  const real = lines.map((l, i) => [l, i + 1]).filter(([l]) => {
    const colors = l.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) || [];
    return colors.some((c) => !ALLOW.test(c)) && !l.includes("data:image");
  });
  real.length ? real.forEach(([l, n]) => bad(`${f}:${n} hard-coded colour: ${l.trim().slice(0, 90)}`)) : ok(`${f}: no hard-coded colours`);
}

// ── 4. phone-safe grids: a bare 1fr column never shrinks below its content → page wider than the phone ──
console.log("Phone-safe grids (minmax(0, 1fr), never a bare 1fr):");
for (const f of ["layout.css", "components.css", "forms.css", "chrome.css", "app.css", "media.css", "overlays.css"]) {
  const lines = readFileSync(join(root, "src/css", f), "utf8").split("\n");
  const hits = lines.map((l, i) => [l, i + 1]).filter(([l]) => /grid-template-columns:[^;]*/.test(l)).filter(([l]) => {
    let v = l.match(/grid-template-columns:([^;]*)/)[1], i;
    while ((i = v.indexOf("minmax(")) >= 0) { // drop every minmax(…) with balanced parentheses
      let d = 0, j = i + 6;
      for (; j < v.length; j++) { if (v[j] === "(") d++; else if (v[j] === ")" && --d === 0) break; }
      v = v.slice(0, i) + v.slice(j + 1);
    }
    return /(^|[\s(,])\d*\.?\d*fr\b/.test(v);
  });
  hits.length ? hits.forEach(([l, n]) => bad(`${f}:${n} bare fr column: ${l.trim().slice(0, 90)}`)) : ok(`${f}: grids are phone-safe`);
}

// ── 5. types: tessera.d.ts lists every public API name and every <tess-*> element ──
console.log("Types (src/tessera.d.ts):");
{
  const idx = readFileSync(join(root, "src/js/index.js"), "utf8");
  const dts = readFileSync(join(root, "src/tessera.d.ts"), "utf8");
  const body = idx.match(/Object\.freeze\(\{([\s\S]*?)\}\);/)[1].replace(/\/\/.*$/gm, "");
  const names = body.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((x) => x.split(":")[0].trim());
  const api = dts.match(/interface TesseraApi \{([\s\S]*?)\n\}/)?.[1] || "";
  const missing = names.filter((n) => !new RegExp(`^\\s*(readonly\\s+)?${n}\\s*[(:<?]`, "m").test(api));
  missing.length ? bad(`TesseraApi is missing: ${missing.join(", ")}`) : ok(`TesseraApi lists all ${names.length} exports`);
  const els = [...idx.matchAll(/define\("(tess-[a-z-]+)"/g)].map((m) => m[1]);
  for (const block of ["HTMLElementTagNameMap", "TesseraElementAttributes", "namespace JSX", "namespace svelteHTML"]) {
    const i = dts.indexOf(block);
    const seg = i < 0 ? "" : dts.slice(i, dts.indexOf("\n}", i));
    const miss = els.filter((e) => !seg.includes(`"${e}"`));
    miss.length ? bad(`${block} is missing: ${miss.join(", ")}`) : ok(`${block}: all ${els.length} elements`);
  }
  const extra = names.length && api.split("\n").map((l) => l.match(/^\s{2}(?:readonly\s+)?([a-zA-Z_]+)\s*[(:<?]/)?.[1]).filter((n) => n && !names.includes(n));
  extra.length ? bad(`TesseraApi declares names that index.js does not export: ${extra.join(", ")}`) : ok("no stale names in TesseraApi");
  // Type-check the fixtures (React 18, React 19, plain DOM) and compile the Svelte adapter when the dev tools are installed
  const tsc = join(root, "node_modules/typescript/bin/tsc");
  try {
    readFileSync(tsc);
    for (const cfg of ["tests/types/tsconfig.json", "tests/types/tsconfig.react19.json"]) {
      try { execFileSync(process.execPath, [tsc, "-p", join(root, cfg)], { stdio: "pipe" }); ok(`tsc -p ${cfg}`); }
      catch (e) { bad(`tsc -p ${cfg}:\n${String(e.stdout || e.message).trim()}`); }
    }
  } catch { console.log("  - typescript not installed, type fixtures skipped (npm install --include=dev)"); }
  try {
    const { compile } = await import("svelte/compiler");
    const r = compile(readFileSync(join(root, "src/adapters/svelte/TessSheet.svelte"), "utf8"), { filename: "TessSheet.svelte", generate: "client" });
    r.warnings.length ? bad(`Svelte adapter warnings: ${r.warnings.map((w) => w.message).join("; ")}`) : ok("Svelte adapter compiles without warnings");
  } catch (e) {
    if (e.code === "ERR_MODULE_NOT_FOUND") console.log("  - svelte not installed, adapter compile skipped");
    else bad(`Svelte adapter: ${e.message}`);
  }
}

console.log(fail ? `\n${fail} failed` : "\nAll checks passed");
process.exit(fail ? 1 : 0);
