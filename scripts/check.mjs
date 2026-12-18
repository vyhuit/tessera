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

console.log(fail ? `\n${fail} failed` : "\nAll checks passed");
process.exit(fail ? 1 : 0);
