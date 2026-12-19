# Tessera

**A lightweight, dependency-free design system**: design tokens, base CSS and Web Components that work in any framework (Svelte, React, plain HTML). Every app keeps its own identity; improve Tessera in one place and every app gets better.

**Live catalog:** https://tessera.trustedhub.qzz.io — every component demoed, token tables, UX patterns, and a playground for app themes.

> A *tessera* is one small tile of a mosaic: each app is a tile, together they make one picture.

## Quick start

```html
<link rel="stylesheet" href="https://tessera.trustedhub.qzz.io/v1/tessera.css">
<script src="https://tessera.trustedhub.qzz.io/v1/tessera.js" defer></script>
```

`/v1/` is always the latest 1.x (auto-updating, never breaking). Pin a version with `/releases/1.0.0/`. Or use jsDelivr: `https://cdn.jsdelivr.net/gh/vyhuit/tessera@1/dist/tessera.css`.

```js
// npm i github:vyhuit/tessera#v1.0.0
import "@vyhuit/tessera/tessera.css";
import "@vyhuit/tessera"; // <tess-*> + window.Tessera
```

```html
<button class="tess-btn">Save</button>
<ul class="tess-list"><li><a class="tess-item tess-item--nav" href="/u/1">…</a></li></ul>
<script>
  if (await Tessera.confirm({ title: "Delete?", tone: "danger", confirmLabel: "Delete" })) Tessera.toast("Deleted", { tone: "ok" });
</script>
```

Your own identity — override tokens only, after `tessera.css`:

```css
:root { --tess-color-accent: light-dark(#4d7c0f, #c8f169); --tess-color-accent-ink: light-dark(#fff, #10140b); }
```

**Recommended for apps you run yourself:** serve Tessera from your own origin through a small reverse proxy to `/v1/` with a cache that falls back to the last good copy. Your CSP stays `'self'`, and your UI keeps working if the CDN is unreachable.

**Language:** built-in UI strings (Close, Cancel, OK, Copied…) follow `<html lang>`: English by default, Vietnamese when `lang` starts with `vi`. Override any string via `Tessera.strings.en.close = "…"`.

## What's inside

| Tier | Contents |
|---|---|
| **Tokens** (`src/tokens/tokens.json`, W3C DTCG) | light/dark colours (`light-dark()`), type (Be Vietnam Pro, OFL), spacing, radius, shadows, motion |
| **Style presets** (`src/tokens/styles.json`) | `data-tess-style="classic | bold | soft | minimal"` on `<html>` or any element swaps colours, heading font, radii and shadows; modern is the default. All pass the same contrast checks |
| **Base CSS** (`@layer tessera.*` — app CSS always wins) | page, type, card, inset grouped list, buttons, inputs, switch, select, segmented, chips, badge, meter, stats, bar chart, banner, empty/skeleton, avatar, launcher tiles, app bar, tab bar, phone-safe app shell + sidebar nav, split view, toolbar, range slider, data table, progress ring/dots/steps, input group (icon/unit/button slots, growing composer) |
| **Web Components** (`window.Tessera`) | `<tess-icon>` (shadow DOM) · server-rendered `<tess-icon>`, `<tess-stepper>`, `<tess-pin>`, `<tess-segmented>`, `<tess-player>` hydrate cleanly (docs/frameworks.md) · `<tess-sheet>`/`Tessera.sheet()` (bottom sheet, or side panel on wide screens; async `busy` actions, `setError`) · `Tessera.viewer()` (full-screen image viewer) · `Tessera.confirm/prompt/alert/choose` (async `onConfirm`) · `Tessera.toast()` · `<tess-segmented>` (form-associated) · `<tess-workspace>` (canvas + inspector) · `<tess-player>` (media bar for any clock) · tabs for `role="tablist"` markup · `Tessera.menu()`/`Tessera.contextMenu()` (anchored menu, bottom sheet on phones, closable via `.close()`/`AbortSignal`) · `<tess-stepper>` · `Tessera.money()` (grouped amounts) · `<tess-pin>` (one-time codes) · `data-tess-copy` · `Tessera.theme` · `Tessera.style` |
| **Layouts** (`site/layouts/`, catalog `/layouts`) | 14 full pages to start from: dashboard, inbox, editor, settings, chat, kanban, media, landing, pricing, article, gallery, feed, sign-in, checkout |
| **Frameworks** | `tessera.d.ts` (types for `window.Tessera`, `<tess-*>` in JSX and Svelte; `tessera-react.d.ts` for React 19) · `TessSheet` adapters for React and Svelte (`adapters/`) · `icons.json` for build-time icons · guide: [docs/frameworks.md](docs/frameworks.md) |
| **For agents** | `/manifest.json` (components + patterns with example HTML, layouts, styles, icons, rules) and `/llms.txt` |

~18 KB gzip CSS + ~21 KB gzip JS, no dependencies.

## Development

```bash
npm install --include=dev     # (--include=dev: needed when NODE_ENV=production)
npm run dev                   # build + catalog at http://127.0.0.1:4173
npm run check                 # WCAG AA contrast, no hard-coded colours, dist matches source
npm test                      # + Playwright visual tests (light/dark × phone/desktop) + behaviour tests
npm run test:update           # intentional UI change → re-capture baselines (inside the pinned Playwright image)
npm run test:n100             # hub: same suite on the build machine in that image (scripts/test-n100.sh)
```

Layout: `src/` (tokens, CSS, JS) → `scripts/build.mjs` → `dist/` (committed, so git/jsDelivr installs work). `site/` → `scripts/build-site.mjs` → `build/site/` (the catalog; code samples are generated from the demos themselves).

## Releasing

```bash
# 1. bump "version" in package.json + add a CHANGELOG.md entry; build; commit dist/ too
# 2. on the server:
bash scripts/release.sh              # build → check → visual tests → www/releases/<version> → /v<major>/ → smoke → tag
bash scripts/release.sh status
bash scripts/release.sh rollback 1.0.0
```

Server: `deploy/` (static nginx, CORS on `/v*/` + `/releases/`, 5-minute cache on `/v1/`, immutable `/releases/`). Versioning and contribution rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) — use it freely. The Be Vietnam Pro font is under the SIL OFL 1.1.
