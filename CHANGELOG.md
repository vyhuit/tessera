# Changelog

Follows [semver](https://semver.org/). Patch/minor releases reach `/v1/` immediately; a major release ships on a new path (`/v2/`) with an upgrade guide.

## 1.4.0 — 2026-12-16

Touch gestures that work the same on phones and tablets, built on one shared helper (`dragGesture` + `canDragFrom` in `util.js`).

- **Sheet**: the side panel (≥ 720px) now **drags right to close**, and the centered card on wide screens **drags down to close**. Before, only the phone bottom sheet had a gesture, so iPad users had none. The panel follows the finger and snaps back if released early; a drag can start anywhere on the panel except a form control, `.tess-no-drag`, or content that can still scroll that way (e.g. a scrolled list, a chip row).
- **Viewer**: **pinch** or **double-tap** (double-click with a mouse) zooms 1×–4× around that point, and dragging pans while zoomed (finger or mouse). Keys <kbd>+</kbd> <kbd>−</kbd> <kbd>0</kbd>. New `v.zoomTo(scale, {x, y})` and `v.zoom`. Swipes now move the image with the finger, and swiping down fades the page back in before closing.
- **Toast**: **swipe sideways or up** to dismiss.
- **Fix — focus ring around dialog titles**: opening `confirm/prompt/alert/choose` or a sheet moves focus to its title (so screen readers read it). iPad Safari, and any browser after a key press, drew the focus ring around that title. Elements focused only for screen readers (`tabindex="-1"` headings/sections/plain `div`s, and dialogs) no longer show a ring; controls keep theirs.
- **Tests**: real touch-event tests (Chrome DevTools Protocol) for every gesture, plus a focus-ring regression test.

## 1.3.0 — 2026-12-15

- **Chips** (`.tess-chips`, `.tess-chip`): toggle/filter pills. On state via `aria-pressed="true"` (toggles) or `aria-current="true"` (navigation); `.tess-chips--scroll` keeps one swipeable row; optional `.tess-chip__count` and `.tess-chip__dot`.
- **Side panel**: `Tessera.sheet({ side: true })` docks the sheet to the right edge on screens ≥ 720px and stays a bottom sheet on phones. `tall: true` opens it at full height; `footer` / `setFooter()` adds a sticky action bar. Declarative: `<tess-sheet side tall>` with `slot="footer"`.
- **Image viewer**: `Tessera.viewer({ items, index, side, onChange, onClose })`, a full-screen dark stage with counter, previous/next (buttons, arrow keys, swipe), swipe down to close, and an optional details panel (right on wide screens, below on phones) with sticky actions. `setItems()` / `refresh()` keep it in sync when the list changes.
- **New tokens**: `color.stage` / `color.stage-ink` (backdrop behind media; contrast-checked).
- **New icons**: `arrow-up`, `arrow-down`, `upload`, `image`, `mic`, `star`, `star-fill`.
- **Tests**: catalog stage screenshots now scroll to a whole-pixel position before capture, and the screenshot timeout is 15s; both remove flaky failures on a busy host.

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
