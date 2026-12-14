#!/usr/bin/env node
// Kiểm tra chất lượng trước khi phát hành (không cần trình duyệt):
//  1. Độ tương phản token đạt WCAG 2.1 AA (chữ 4.5:1, chữ lớn / thành phần 3:1) ở cả sáng lẫn tối
//  2. dist/ khớp nguồn (đã build) và JS hợp lệ
//  3. Không có màu hex cứng trong CSS thành phần (mọi màu đi qua token) — trừ danh sách cho phép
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

// ── 1. tương phản ──
function rgb(s) {
  s = s.trim();
  if (s.startsWith("#")) { const h = s.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const m = s.match(/rgba?\(([^)]+)\)/); const p = m[1].split(",").map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
}
const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])).concat(1);
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const PAIRS = [
  // [chữ, nền, ngưỡng]
  ["ink", "canvas", 4.5], ["ink", "surface", 4.5], ["ink-2", "canvas", 4.5], ["ink-2", "surface", 4.5], ["ink-2", "surface-2", 4.5],
  ["ink-3", "surface", 4.5], ["ink-3", "canvas", 4.5],
  ["accent", "surface", 4.5], ["accent", "canvas", 4.5], ["accent-ink", "accent", 4.5],
  ["ok", "surface", 4.5], ["warn", "surface", 4.5], ["bad", "surface", 4.5], ["info", "surface", 4.5],
  ["toast-ink", "toast", 4.5],
];
console.log("Tương phản (WCAG AA):");
for (const mode of ["light", "dark"]) {
  for (const [fg, bg, min] of PAIRS) {
    const b = rgb(C[bg].$value[mode]);
    const r = ratio(over(rgb(C[fg].$value[mode]), b), b);
    (r >= min ? ok : bad)(`${mode.padEnd(5)} ${fg} / ${bg}: ${r.toFixed(2)} (cần ${min})`);
  }
}

// ── 2. dist + JS ──
console.log("dist:");
try { execFileSync(process.execPath, ["--check", join(root, "dist/tessera.js")]); ok("tessera.js hợp lệ"); } catch (e) { bad("tessera.js lỗi cú pháp: " + e.message); }
const css = readFileSync(join(root, "dist/tessera.css"), "utf8");
const ver = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
(css.includes(`Tessera ${ver} `) ? ok : bad)(`dist khớp phiên bản ${ver}`);
const opens = (css.match(/{/g) || []).length, closes = (css.match(/}/g) || []).length;
(opens === closes ? ok : bad)(`ngoặc CSS cân bằng (${opens})`);

// ── 3. không hard-code màu trong thành phần ──
console.log("Token là luật:");
const ALLOW = /#fff\b|#000\b|%23|rgba\(0, 0, 0|rgba\(255, 255, 255/; // trắng/đen tuyệt đối (núm switch, bóng), data-URI
for (const f of ["layout.css", "components.css", "chrome.css", "overlays.css"]) {
  const lines = readFileSync(join(root, "src/css", f), "utf8").split("\n");
  const real = lines.map((l, i) => [l, i + 1]).filter(([l]) => {
    const colors = l.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) || [];
    return colors.some((c) => !ALLOW.test(c)) && !l.includes("data:image");
  });
  real.length ? real.forEach(([l, n]) => bad(`${f}:${n} màu cứng: ${l.trim().slice(0, 90)}`)) : ok(`${f}: không có màu cứng`);
}

console.log(fail ? `\n${fail} lỗi` : "\nTất cả đạt");
process.exit(fail ? 1 : 0);
