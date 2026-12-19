#!/usr/bin/env node
// Build Tessera → dist/  (no dependencies beyond Node ≥ 20)
//   dist/tessera.css   tokens + reset + base + components (cascade layers)
//   dist/tessera.js    Web Components + window.Tessera API (classic script; works with <script defer> and import)
//   dist/tokens.css    tokens only (for apps that want just tier 1)
//   dist/tokens.json   source tokens (DTCG)
//   dist/fonts/        Be Vietnam Pro (OFL)
//   dist/tessera.d.ts  types for window.Tessera + <tess-*> (JSX, Svelte) · dist/tessera-react.d.ts (React 19 JSX)
//   dist/icons.json    { name: "<svg …>" } for build-time inlining (same markup as Tessera.icon(name))
//   dist/adapters/     framework adapters as source (React TessSheet.tsx, Svelte TessSheet.svelte)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => join(root, "src", p);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const VERSION = pkg.version;
const out = join(root, "dist");

const banner = (kind) => `/*! Tessera ${VERSION} — ${kind} · MIT License · https://tessera.trustedhub.qzz.io */\n`;

// ── token → CSS ─────────────────────────────────────────────
const tokens = JSON.parse(readFileSync(src("tokens/tokens.json"), "utf8"));
const flat = []; // [name, value]
(function walk(node, path) {
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith("$")) continue;
    if (v && typeof v === "object" && "$value" in v) flat.push([[...path, k].join("-"), v.$value]);
    else if (v && typeof v === "object") walk(v, [...path, k]);
  }
})(tokens, []);

const isColorPair = (name, v) => typeof v === "object" && name.startsWith("color-");
const light = [], dark = [], plain = [];
for (const [name, v] of flat) {
  const prop = `--tess-${name}`;
  if (typeof v !== "object") plain.push(`  ${prop}: ${v};`);
  else if (isColorPair(name, v)) plain.push(`  ${prop}: light-dark(${v.light}, ${v.dark});`);
  else { light.push(`  ${prop}: ${v.light};`); dark.push(`  ${prop}: ${v.dark};`); }
}
// light-dark() only accepts colours → shadows switch via selectors
const tokensCss = `@layer tessera.tokens {
:root, :host {
${plain.join("\n")}
${light.join("\n")}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]), :host {
${dark.map((l) => "  " + l).join("\n")}
  }
}
:root[data-theme="dark"], .tess-dark {
${dark.join("\n")}
}
:root[data-theme="light"], .tess-light {
${light.join("\n")}
}
}
`;

// ── style presets (src/tokens/styles.json) → [data-tess-style="…"] overrides, emitted last so they win ──
const styles = JSON.parse(readFileSync(src("tokens/styles.json"), "utf8"));
const STYLE_NAMES = Object.keys(styles).filter((k) => !k.startsWith("$"));
const stylesCss = `@layer tessera.tokens {\n${STYLE_NAMES.map((name) => {
  const decl = Object.entries(styles[name]).filter(([k]) => !k.startsWith("$")).map(([k, v]) =>
    `  --tess-${k}: ${typeof v === "object" ? `light-dark(${v.light}, ${v.dark})` : v};`).join("\n");
  return `:root[data-tess-style="${name}"], [data-tess-style="${name}"] {\n${decl}\n}`;
}).join("\n")}\n}\n`;

// ── gom CSS ─────────────────────────────────────────────────
const LAYERS = "@layer tessera.tokens, tessera.reset, tessera.base, tessera.components;\n";
const cssParts = ["base.css", "layout.css", "components.css", "forms.css", "chrome.css", "app.css", "media.css", "styles.css", "overlays.css"].map((f) => readFileSync(src("css/" + f), "utf8"));
const fonts = readFileSync(src("fonts/fonts.css"), "utf8");
const css = banner("CSS") + LAYERS + fonts + "\n" + tokensCss + stylesCss + "\n" + cssParts.join("\n") + "\n@layer tessera.components { tess-sheet { display: contents; } }\n";

// ── bundle JS (order = dependencies) ─────────────────────────
const jsOrder = ["util.js", "icons.js", "toast.js", "sheet.js", "viewer.js", "dialog.js", "controls.js", "forms.js", "menu.js", "tabs.js", "workspace.js", "player.js", "index.js"];
const js = banner("JS") + `(() => {
"use strict";
const VERSION = ${JSON.stringify(VERSION)};
const STYLES = ${JSON.stringify(["modern", ...STYLE_NAMES])};
if (window.Tessera) { if (window.Tessera.version !== VERSION) console.warn("[tessera] " + window.Tessera.version + " already loaded, ignoring " + VERSION); return; }
${jsOrder.map((f) => `// ─── ${f} ───\n` + readFileSync(src("js/" + f), "utf8")).join("\n")}
})();
`;

// ── ghi ─────────────────────────────────────────────────────
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "fonts"), { recursive: true });
writeFileSync(join(out, "tessera.css"), css);
writeFileSync(join(out, "tessera.js"), js);
writeFileSync(join(out, "tokens.css"), banner("tokens") + LAYERS + tokensCss);
writeFileSync(join(out, "tokens.json"), JSON.stringify(tokens, null, 2) + "\n");
writeFileSync(join(out, "styles.json"), JSON.stringify(styles, null, 2) + "\n");
for (const f of readdirSync(src("fonts"))) if (f.endsWith(".woff2") || f === "OFL.txt") cpSync(src("fonts/" + f), join(out, "fonts", f));
for (const f of ["tessera.d.ts", "tessera-react.d.ts"]) cpSync(src(f), join(out, f));
cpSync(src("adapters"), join(out, "adapters"), { recursive: true });
// icons.json: run icons.js without a DOM (HTMLElement stub) and keep what Tessera.icon() returns
const iconMod = runInNewContext(readFileSync(src("js/icons.js"), "utf8") + "\n;({ ICONS, icon })", { HTMLElement: class {} });
const iconsJson = Object.fromEntries(Object.keys(iconMod.ICONS).map((n) => [n, iconMod.icon(n)]));
writeFileSync(join(out, "icons.json"), JSON.stringify(iconsJson, null, 1) + "\n");

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + " KB";
const gz = (s) => (gzipSync(s).length / 1024).toFixed(1) + " KB gzip";
console.log(`Tessera ${VERSION} → dist/`);
console.log(`  tessera.css  ${kb(css)} (${gz(css)})`);
console.log(`  tessera.js   ${kb(js)} (${gz(js)})`);
console.log(`  ${flat.length} token · styles: ${STYLE_NAMES.join(", ")} · ${Object.keys(iconsJson).length} icons`);
