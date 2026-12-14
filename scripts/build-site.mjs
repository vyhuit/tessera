#!/usr/bin/env node
// Build the catalog site → build/site/
//  - site/pages/*.html  (first line: <!-- title | description | slug -->) wrapped in site/layout.html
//  - <div class="demo"> … </div> → live preview + source code generated FROM the demo itself (they can't drift)
//  - {{tokens:colors}} … → token tables generated from src/tokens/tokens.json
//  - CHANGELOG.md → /changelog
//  - dist/ → build/site/v1/ (local preview only; on the server /v1/ is a symlink to /releases/<version>/ — scripts/release.sh)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(root, "site"), OUT = join(root, "build/site");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const tokens = JSON.parse(readFileSync(join(root, "src/tokens/tokens.json"), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const NAV = [["/", "Overview", "home"], ["/start", "Get started", "start"], ["/tokens", "Tokens", "tokens"], ["/components", "Components", "components"], ["/patterns", "Patterns", "patterns"], ["/themes", "Theming", "themes"], ["/changelog", "Changelog", "changelog"]];
const NAV_ICON = { home: "home", start: "bolt", tokens: "palette", components: "grid", patterns: "layers", themes: "sparkle", changelog: "clock" };

// ── simple HTML/JS/CSS syntax highlighting (runs at build time) ──
function highlight(code, lang = "html") {
  let s = esc(code);
  if (lang === "html") {
    s = s.replace(/&lt;!--[\s\S]*?--&gt;/g, (m) => `<span class="t-com">${m}</span>`);
    s = s.replace(/(&lt;\/?)([a-z][a-z0-9-]*)([\s\S]*?)(\/?&gt;)/g, (_, a, tag, attrs, b) =>
      `${a}<span class="t-tag">${tag}</span>${attrs.replace(/([a-z-:@.]+)(=)(&quot;[\s\S]*?&quot;)/g, '<span class="t-attr">$1</span>$2<span class="t-str">$3</span>')}${b}`);
  } else {
    s = s.replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g, '<span class="t-com">$1</span>');
    s = s.replace(/(&quot;[^&\n]*?&quot;|'[^'\n]*?'|`[^`]*?`)/g, '<span class="t-str">$1</span>');
    s = s.replace(/\b(const|let|await|async|import|from|export|return|function|new|if|else)\b/g, '<span class="t-kw">$1</span>');
  }
  return s;
}
function dedent(s) {
  const lines = s.replace(/^\n+|\s+$/g, "").split("\n");
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
  return lines.map((l) => l.slice(ind)).join("\n");
}
const copyBtn = `<button class="tess-icon-btn tess-icon-btn--sm tess-icon-btn--plain copy-btn" type="button" aria-label="Copy code"><tess-icon name="copy"></tess-icon></button>`;
const codeBlock = (code, lang) => `<div class="code">${copyBtn}<pre><code>${highlight(dedent(code), lang)}</code></pre></div>`;

// <div class="demo" data-center data-open data-code="…optional…"> … </div>  (no demos nested inside demos)
function demos(html) {
  return html.replace(/<div class="demo"([^>]*)>([\s\S]*?)<\/div><!--\/demo-->/g, (_, attrs, inner) => {
    const center = /data-center/.test(attrs);
    const open = /data-open/.test(attrs);
    const style = (attrs.match(/data-style="([^"]*)"/) || [])[1] || "";
    const code = dedent(inner.replace(/<!--hide-->[\s\S]*?<!--\/hide-->/g, ""));
    return `<div class="demo"><div class="demo__stage${center ? " demo__stage--center" : ""}"${style ? ` style="${style}"` : ""}>${inner}</div>
<details class="demo__code"${open ? " open" : ""}><summary><tess-icon name="chevron-right"></tess-icon>Code</summary>${copyBtn}<pre><code>${highlight(code)}</code></pre></details></div>`;
  });
}
// ```html … ``` in a page → code block
const fences = (html) => html.replace(/```(\w+)\n([\s\S]*?)```/g, (_, lang, code) => codeBlock(code, lang));

// ── token tables ──
const flat = (group) => Object.entries(tokens[group]).filter(([k]) => !k.startsWith("$"));
const TOKENS = {
  colors: () => `<div class="swatches">${flat("color").map(([k, v]) => `<button class="swatch" type="button" data-tess-copy="var(--tess-color-${k})" data-tess-copy-label="--tess-color-${k}">
    <div class="swatch__pair"><span style="background:${v.$value.light}">${v.$value.light.startsWith("#") ? v.$value.light : "light"}</span><span style="background:${v.$value.dark}">${v.$value.dark.startsWith("#") ? v.$value.dark : "dark"}</span></div>
    <div class="swatch__meta"><span class="swatch__name">${k}</span><span class="swatch__var">--tess-color-${k}</span>${v.$description ? `<span class="swatch__desc">${esc(v.$description)}</span>` : ""}</div></button>`).join("")}</div>`,
  text: () => `<div class="scale">${flat("text").map(([k, v]) => `<div class="scale__row"><code>text-${k}</code><div class="type-sample" style="font-size:${v.$value};font-weight:${parseInt(v.$value) >= 22 ? 700 : 500};letter-spacing:${parseInt(v.$value) >= 22 ? "-.02em" : "0"}">Every tile its own color</div><span class="v">${v.$value}</span></div>`).join("")}</div>`,
  space: () => `<div class="scale">${flat("space").map(([k, v]) => `<div class="scale__row"><code>space-${k}</code><div><div class="scale__bar" style="width:${v.$value}"></div></div><span class="v">${v.$value}</span></div>`).join("")}</div>`,
  radius: () => `<div class="scale">${flat("radius").map(([k, v]) => `<div class="scale__row"><code>radius-${k}</code><div><div class="scale__box" style="border-radius:${v.$value}"></div></div><span class="v">${v.$value}</span></div>`).join("")}</div>`,
  shadow: () => `<div class="scale">${flat("shadow").map(([k]) => `<div class="scale__row"><code>shadow-${k}</code><div style="padding:12px 4px"><div class="shadow-box" style="box-shadow:var(--tess-shadow-${k})"></div></div><span class="v">differs in light / dark</span></div>`).join("")}</div>`,
  motion: () => `<div class="scale">${Object.entries(tokens.motion).map(([k, v]) => `<div class="scale__row"><code>motion-${k}</code><div class="tess-small">${esc(v.$description || (v.$type === "duration" ? "Duration" : "Easing"))}</div><span class="v">${esc(v.$value)}</span></div>`).join("")}</div>`,
  size: () => `<div class="scale">${flat("size").map(([k, v]) => `<div class="scale__row"><code>size-${k}</code><div class="tess-small">${esc(v.$description || "")}</div><span class="v">${v.$value}</span></div>`).join("")}</div>`,
  icons: () => {
    const src = readFileSync(join(root, "src/js/icons.js"), "utf8");
    const names = [...src.matchAll(/^\s+"?([a-z-]+)"?: '/gm)].map((m) => m[1]);
    return `<div class="icons">${names.map((n) => `<button type="button" data-tess-copy='&lt;tess-icon name="${n}"&gt;&lt;/tess-icon&gt;' data-tess-copy-label="${n}"><tess-icon name="${n}"></tess-icon>${n}</button>`).join("")}</div>`;
  },
};
const tokenBlocks = (html) => html.replace(/\{\{tokens:(\w+)\}\}/g, (_, k) => TOKENS[k]());

// ── minimal markdown for CHANGELOG ──
function md(src) {
  const out = [];
  let list = false;
  for (const line of src.split("\n")) {
    const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a class="tess-link" href="$2">$1</a>');
    if (/^- /.test(line)) { if (!list) { out.push('<ul class="plain">'); list = true; } out.push(`<li>${inline(line.slice(2))}</li>`); continue; }
    if (list) { out.push("</ul>"); list = false; }
    if (/^## /.test(line)) out.push(`<h2>${inline(line.slice(3))}</h2>`);
    else if (/^### /.test(line)) out.push(`<h3>${inline(line.slice(4))}</h3>`);
    else if (/^# /.test(line)) continue;
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push("</ul>");
  return out.join("\n");
}

// ── assemble pages ──
const layout = readFileSync(join(SITE, "layout.html"), "utf8");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(SITE, "assets"), join(OUT, "assets"), { recursive: true });

const pages = readdirSync(join(SITE, "pages")).filter((f) => f.endsWith(".html"));
const changelog = md(readFileSync(join(root, "CHANGELOG.md"), "utf8"));
const render = (slug, title, description, body) => {
  const nav = NAV.map(([href, label, s]) => `<a class="tess-tabs__item" href="${href}"${s === slug ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  const menu = NAV.map(([href, label, s]) => `<li><a class="tess-item tess-item--nav${s === slug ? " tess-item--accent" : ""}" href="${href}"><span class="tess-item__lead"><tess-icon name="${NAV_ICON[s]}"></tess-icon></span><span class="tess-item__main"><span class="tess-item__title">${label}</span></span></a></li>`).join("");
  return layout.replace(/\{\{title\}\}/g, esc(title)).replace(/\{\{description\}\}/g, esc(description)).replace(/\{\{version\}\}/g, pkg.version)
    .replace("{{slug}}", slug).replace("{{nav}}", nav).replace("{{menu}}", menu).replace("{{body}}", body);
};
for (const f of pages) {
  const raw = readFileSync(join(SITE, "pages", f), "utf8");
  const [, meta, rest] = raw.match(/^<!--([\s\S]*?)-->\n([\s\S]*)$/);
  const [title, description, slug] = meta.split("|").map((s) => s.trim());
  let body = rest.replace(/\{\{version\}\}/g, pkg.version).replace("{{changelog}}", changelog);
  body = fences(demos(tokenBlocks(body)));
  if (slug === "404") { writeFileSync(join(OUT, "404.html"), render(slug, title, description, body)); continue; }
  const dir = slug === "home" ? OUT : join(OUT, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), render(slug, title, description, body));
}

// local preview copies
cpSync(join(root, "dist"), join(OUT, "v1"), { recursive: true });
cpSync(join(root, "dist"), join(OUT, "releases", pkg.version), { recursive: true });
writeFileSync(join(OUT, "robots.txt"), "User-agent: *\nDisallow: /adoption/\n");
console.log(`Site → build/site/ (${pages.length} pages)`);
