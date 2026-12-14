# Changelog

Follows [semver](https://semver.org/). Patch/minor releases reach `/v1/` immediately; a major release ships on a new path (`/v2/`) with an upgrade guide.

## 1.2.0 — 2026-12-14

- **New icons**: `bot`, `book`, `receipt`, `heart`, `kanban`, `cloud`. They cover the app launcher tiles that used to fall back to emoji.

## 1.1.0 — 2026-12-14

- **English first.** Built-in UI strings (Close, Cancel, OK, copy toasts…) now default to English. Vietnamese is used when `<html lang>` starts with `vi`. Pages that relied on the old Vietnamese default without setting `lang="vi"` should add it.
- **Docs**: the catalog, README, CONTRIBUTING, source comments and scripts are now in English.
- **Fix (catalog)**: on phones, scrolling the Components page stopped dead mid-swipe. The table-of-contents scrollspy called `scrollIntoView()`, which also moved the page and cancelled momentum scrolling. It now only scrolls the chip strip sideways; a regression test guards it.

## 1.0.0 — 2026-12-14

First release.

- **Tokens** (W3C DTCG): light/dark colours via `light-dark()`, type scale, spacing, radius, shadows, motion, sizes. Every text/background pair meets WCAG AA.
- **Font**: self-hosted Be Vietnam Pro (OFL), split by script (Vietnamese/Latin) so only the needed subset loads.
- **Base CSS** in `@layer tessera.*`: page, type, card, grouped list, buttons, inputs, switch, select, segmented, badge, status dot, meter, stats, mini bar chart, banner, empty state, skeleton, avatar, launcher tiles, code/kbd, app bar, bottom tab bar, pill tabs.
- **Web Components**: `<tess-icon>` (52 icons), `<tess-sheet>` + `Tessera.sheet()` (swipe down to close, avoids the keyboard), `Tessera.confirm/prompt/alert/choose`, `Tessera.toast()`, `<tess-segmented>`, `data-tess-copy`, `Tessera.theme`.
- **Releases**: auto-updating `/v1/`, immutable `/releases/<version>/`, one-command rollback.
- **Checks**: token contrast, no hard-coded colours, Playwright visual comparison (light/dark × phone/desktop).
- Pilots: hub-billing and ops-console.
