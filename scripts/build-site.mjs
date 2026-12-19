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

const NAV = [["/", "Overview", "home"], ["/start", "Get started", "start"], ["/tokens", "Tokens", "tokens"], ["/components", "Components", "components"], ["/patterns", "Patterns", "patterns"], ["/layouts", "Layouts", "layouts"], ["/themes", "Theming", "themes"], ["/changelog", "Changelog", "changelog"]];
const NAV_ICON = { home: "home", start: "bolt", tokens: "palette", components: "grid", patterns: "layers", layouts: "sidebar", themes: "sparkle", changelog: "clock" };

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

// ── layout templates (site/layouts/*.html) → full standalone pages at /layouts/<slug>/ ──
// First line: <!-- Title | description | category (app|content|flow) | suggested style -->, then optional <style>, then <body>…</body>.
const STYLES_JSON = JSON.parse(readFileSync(join(root, "src/tokens/styles.json"), "utf8"));
const STYLE_LIST = [["modern", "Modern", "The base look: clean, light glass, iOS-like rhythm."],
  ...Object.entries(STYLES_JSON).filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, v.$label, v.$description])];
const LAYOUTS = readdirSync(join(SITE, "layouts")).filter((f) => f.endsWith(".html")).map((f) => {
  const raw = readFileSync(join(SITE, "layouts", f), "utf8");
  const [, meta, rest] = raw.match(/^<!--([\s\S]*?)-->\n([\s\S]*)$/);
  const [title, description, category, style] = meta.split("|").map((x) => x.trim());
  return { slug: f.replace(/\.html$/, ""), title, description, category, style, rest };
});
const ORDER = ["dashboard", "inbox", "editor", "settings", "chat", "kanban", "media", "landing", "pricing", "article", "gallery", "feed", "auth", "checkout"];
LAYOUTS.sort((a, b) => (ORDER.indexOf(a.slug) + 1 || 99) - (ORDER.indexOf(b.slug) + 1 || 99));
const layoutPage = (l) => {
  const head = l.rest.match(/^\s*(<style>[\s\S]*?<\/style>)\s*/);
  const body = head ? l.rest.slice(head[0].length) : l.rest;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(l.title)} — Tessera layout</title>
<meta name="description" content="${esc(l.description)}">
<link rel="stylesheet" href="/v1/tessera.css">
<!-- Catalog preview only: ?style=classic|bold|soft|minimal and ?theme=light|dark. In your app set data-tess-style on <html> yourself. -->
<script>(function(){var q=new URLSearchParams(location.search),s=q.get("style"),t=q.get("theme"),r=document.documentElement;if(s&&s!=="modern")r.dataset.tessStyle=s;if(t==="light"||t==="dark")r.dataset.theme=t;})()</script>
<script src="/v1/tessera.js" defer></script>
${head ? head[1] + "\n" : ""}</head>
${body.trim()}
</html>
`;
};
const CAT = { app: "App screen", content: "Content", flow: "Flow" };
const layoutCards = () => LAYOUTS.map((l) => `<article class="lay" data-cat="${l.category}" data-slug="${l.slug}" data-style="${l.style}">
  <div class="lay__frame"><iframe title="${esc(l.title)} — live preview" loading="lazy" tabindex="-1" src="/layouts/${l.slug}/"></iframe></div>
  <div class="lay__meta">
    <div class="tess-spread"><h3 class="tess-h3">${esc(l.title)}</h3><span class="tess-badge tess-badge--neutral">${CAT[l.category] || l.category}</span></div>
    <p class="tess-small">${esc(l.description)}</p>
    <div class="tess-cluster"><a class="tess-btn tess-btn--sm" href="/layouts/${l.slug}/" target="_blank" rel="noopener" data-open><tess-icon name="external"></tess-icon>Open</a>
      <button class="tess-btn tess-btn--sm tess-btn--secondary" type="button" data-copy-layout="${l.slug}"><tess-icon name="copy"></tess-icon>Copy HTML</button>
      <button class="tess-btn tess-btn--sm tess-btn--ghost" type="button" data-try-style="${l.style}">Suggested: ${esc(STYLE_LIST.find(([k]) => k === l.style)?.[1] || l.style)}</button></div>
  </div></article>`).join("\n");
const styleCards = () => STYLE_LIST.map(([k, label, d]) => `<button class="style-card" type="button" data-style-pick="${k}" aria-pressed="${k === "modern"}"${k === "modern" ? "" : ` data-tess-style="${k}"`}>
  <span class="style-card__demo"><span class="tess-title" style="font-size:26px">Aa</span><span class="tess-btn tess-btn--sm">Button</span><span class="tess-chip" aria-pressed="true">Chip</span></span>
  <span class="style-card__name">${esc(label)}</span><span class="tess-small">${esc(d)}</span></button>`).join("\n");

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
  let body = rest.replace(/\{\{version\}\}/g, pkg.version).replace("{{changelog}}", changelog).replace("{{layouts}}", layoutCards).replace("{{styles}}", styleCards);
  body = fences(demos(tokenBlocks(body)));
  if (slug === "404") { writeFileSync(join(OUT, "404.html"), render(slug, title, description, body)); continue; }
  const dir = slug === "home" ? OUT : join(OUT, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), render(slug, title, description, body));
}

for (const l of LAYOUTS) { mkdirSync(join(OUT, "layouts", l.slug), { recursive: true }); writeFileSync(join(OUT, "layouts", l.slug, "index.html"), layoutPage(l)); }

// ── machine-readable catalog for AI agents and tools: /manifest.json + /llms.txt ──
const strip = (h) => h.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
function sectionsOf(file) {
  const raw = readFileSync(join(SITE, "pages", file), "utf8");
  return [...raw.matchAll(/<section id="([^"]+)">\s*<h2>[\s\S]*?>([^<]+)<\/a><\/h2>([\s\S]*?)\n    <\/section>/g)].map(([, id, title, inner]) => ({
    id, title: strip(title),
    summary: [...inner.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => strip(m[1])).join(" "),
    examples: [...inner.matchAll(/<div class="demo"[^>]*>([\s\S]*?)<\/div><!--\/demo-->/g)].map((m) => dedent(m[1].replace(/<!--hide-->[\s\S]*?<!--\/hide-->/g, ""))),
    snippets: [...inner.matchAll(/```(\w+)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1], code: dedent(m[2]) })),
  }));
}
const iconNames = [...readFileSync(join(root, "src/js/icons.js"), "utf8").matchAll(/^\s+"?([a-z-]+)"?: '/gm)].map((m) => m[1]);
const SITE_URL = "https://tessera.trustedhub.qzz.io";
const manifest = {
  name: "Tessera", version: pkg.version, license: "MIT", site: SITE_URL,
  load: { css: `${SITE_URL}/v1/tessera.css`, js: `${SITE_URL}/v1/tessera.js`, pinned: `${SITE_URL}/releases/${pkg.version}/`, tokens: `${SITE_URL}/v1/tokens.json`, styles: `${SITE_URL}/v1/styles.json` },
  rules: [
    "Use only var(--tess-*) tokens for colour, spacing, radius and shadow; never hard-code colours.",
    "Grid columns that hold content are minmax(0, 1fr), never a bare 1fr; wide content scrolls inside its own box.",
    "One primary (accent) button per screen; destructive actions confirm with Tessera.confirm({ tone: 'danger' }).",
    "Show/hide with the hidden attribute; Tessera's [hidden] always wins.",
    "User-facing strings follow <html lang>: English by default, Vietnamese with lang=\"vi\".",
    "Pick a style preset with data-tess-style on <html> (classic | bold | soft | minimal); modern is the default.",
  ],
  styles: STYLE_LIST.map(([id, label, description]) => ({ id, label, description, attribute: id === "modern" ? null : `data-tess-style="${id}"` })),
  components: sectionsOf("components.html"),
  patterns: sectionsOf("patterns.html"),
  layouts: LAYOUTS.map((l) => ({ id: l.slug, title: l.title, description: l.description, category: l.category, suggestedStyle: l.style, url: `${SITE_URL}/layouts/${l.slug}/`, html: layoutPage(l) })),
  icons: iconNames,
  api: ["Tessera.sheet(opts)", "Tessera.viewer(opts)", "Tessera.confirm/alert/prompt/choose(opts)", "Tessera.toast(text, opts)", "Tessera.copy(text)", "Tessera.theme.set(mode)",
    "Tessera.style.set(name)", "Tessera.selectTab(tab)", "Tessera.syncRange(input)", "Tessera.icon(name)", "Tessera.avatar(name, opts)",
    "Tessera.menu(anchor, items, { signal }) → Promise with .close()", "Tessera.contextMenu(el, items, opts) → detach (+ .close())", "Tessera.money(input, opts)",
    "Tessera.sheet({ busy: true, actions }) (async actions)", "Tessera.confirm/prompt({ onConfirm })",
    "<tess-icon>", "<tess-sheet>", "<tess-segmented>", "<tess-workspace>", "<tess-player>", "<tess-stepper>", "<tess-pin>",
    `${SITE_URL}/v1/tessera.d.ts (types)`, `${SITE_URL}/v1/icons.json (icon SVGs for build-time inlining)`],
};
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
writeFileSync(join(OUT, "llms.txt"), `# Tessera ${pkg.version}

> A dependency-free design system (tokens → CSS → Web Components) for phone-first web apps. MIT.

Load: <link rel="stylesheet" href="${SITE_URL}/v1/tessera.css"> and <script src="${SITE_URL}/v1/tessera.js" defer></script>
Full machine-readable catalog (every component with summary + example HTML, patterns, ${LAYOUTS.length} full-page layouts, styles, icons): ${SITE_URL}/manifest.json

## Rules
${manifest.rules.map((r) => `- ${r}`).join("\n")}

## Styles
${manifest.styles.map((x) => `- ${x.id}: ${x.description}`).join("\n")}

## Components
${manifest.components.map((c) => `- ${c.title} (${SITE_URL}/components#${c.id})`).join("\n")}

## Patterns
${manifest.patterns.map((c) => `- ${c.title} (${SITE_URL}/patterns#${c.id})`).join("\n")}

## Layouts (start a new screen from one of these)
${LAYOUTS.map((l) => `- ${l.title} — ${l.description} ${SITE_URL}/layouts/${l.slug}/`).join("\n")}

## Icons
${iconNames.join(", ")}
`);

// local preview copies
cpSync(join(root, "dist"), join(OUT, "v1"), { recursive: true });
cpSync(join(root, "dist"), join(OUT, "releases", pkg.version), { recursive: true });
writeFileSync(join(OUT, "robots.txt"), "User-agent: *\nDisallow: /adoption/\n");
console.log(`Site → build/site/ (${pages.length} pages, ${LAYOUTS.length} layouts, manifest ${manifest.components.length} components / ${manifest.patterns.length} patterns)`);
