# Changelog

Follows [semver](https://semver.org/). Patch/minor releases reach `/v1/` immediately; a major release ships on a new path (`/v2/`) with an upgrade guide.

## 1.9.0 — 2026-12-19

Server rendering for the remaining elements: `<tess-stepper>`, `<tess-pin>`, `<tess-segmented>` and `<tess-player>` can now be rendered by Next.js / SvelteKit and hydrate without a mismatch, as `<tess-icon>` did in 1.8 (TESS-63).

- **Progressive server markup** for all four. Each element has a documented markup (docs/frameworks.md, catalog under each element): the app renders the parts (stepper −/+ buttons and unit, PIN cells and input, player bar) and the element only wires them up. It adds no node and sets no attribute while the markup matches its state. Before, the elements built their children and attributes when `tessera.js` connected them, before hydration, so React threw #418 and apps rendered them only after hydration; that workaround can go. *Why light DOM and not shadow DOM:* the parts keep their classes, so `tess-player--stage`, `size="sm|lg"` and app CSS on the parts keep working, and markup without the parts still builds them as before.
- **Writes only on change.** State attributes and text (`disabled` at the stepper's ends, `aria-pressed`, the player's times and labels, the PIN cells) are written only when they differ from what is there. Labels you render (any language) are kept; the play/pause label changes when the state does.
- **Waits for its children.** With `tessera.js` in `<head>`, an element used to start before its children were parsed (the PIN then built a second input next to the server's, the stepper never started). Elements now start once their children are parsed.
- **`<tess-segmented>`**: the `group` role goes through `ElementInternals` (attribute fallback where unsupported); buttons get `type="button"` only when they have no `type`, and `aria-pressed` only when it is wrong. Without a `value` attribute the value is kept inside the element (no attribute written; `.value` returns it). It follows a changed `value` attribute (controlled from React/Svelte). **Form-associated:** with `name`, its value is submitted with the form and in `FormData`, and form reset restores the first value.
- **`<tess-stepper>`**: uses two `.tess-stepper__btn` children when present (first is −, last is +). Steps now reach a React-controlled `<input value onChange>` (the value is written through the native setter, which React notices; before, React missed −/+ steps). The value is submitted by the input, as before.
- **`<tess-pin>`**: uses an `<input>` child and its `.tess-pin__cell` siblings when present. The active-cell mark (`is-active`) is painted only while the input has focus — it was only visible then anyway (`:focus-within`), so nothing looks different.
- **`<tess-player>`**: uses a `.tess-player` child when present. `aria-valuetext` is set only once a duration is known (the slider is disabled before). `update()` / `.media` work before the element has started.
- **`Tessera.syncRange()`** writes `--tess-range-fill` only when it changes (0% is the CSS default), so server-rendered `.tess-range` sliders at their minimum are left alone too.
- **CSS:** `tess-stepper[size="sm|lg"]` sizes a `<tess-icon>` in the buttons like the built `<svg>`.
- **Types:** `TessSegmentedElement` has `name` and `form`; `name` attribute.
- **Compatibility:** audited every hub app that uses these elements — hub-billing (`<tess-segmented>` with `value`/class, read through `.value`), llm-proxy (`<tess-segmented>` + `change`), phim (`<tess-segmented>` read through `.value`/`getAttribute`, `<tess-player for>`) — plus the `tess-seg` class users (cast, posa, reel, ops-console: not the element, unaffected). All keep working without edits; `tests/v19.spec.mjs` covers their markup.
- **Tests:** `tests/v19.spec.mjs` — React 18 `renderToString` + `hydrateRoot` after `tessera.js` with all four elements and zero console errors or warnings, the server HTML unchanged before hydration, values reaching React state, and the form submitting stepper, PIN and segmented values; plain server HTML unchanged with `tessera.js` at the end of `<body>` and in `<head>`; form reset; server markup rendering the same as built markup (light and dark); the hub apps' old markup. **No visual baseline changed:** the catalog demos use the built markup, and the full suite passes against the 1.8 baselines.

## 1.8.0 — 2026-12-19

Framework-friendly release: icons that survive server rendering, types, sheet components for React and Svelte, menus closable from code, and sheet/dialog actions that wait for their work.

- **`<tess-icon>` is safe in server-rendered pages** (TESS-56). The icon now draws into an open shadow root and no longer writes an `<svg>` child or `aria-hidden`/`role` attributes onto itself, so React and Svelte hydrate the server HTML without a mismatch (Next.js threw React error #418 on every load). Accessibility goes through `ElementInternals` (`label` → image with that name, no label → hidden); browsers without ARIA on ElementInternals still get the attributes. Every sizing rule already targeted the host, so icons render the same: the visual snapshots of every component with icons are unchanged. New: `tess-icon::part(svg)` and `--tess-icon-stroke` to restyle the drawing. **Migration:** app CSS that reached into the icon (`tess-icon svg {…}`) must move to `tess-icon::part(svg)` (no hub app had such a rule); tests that found labelled icons with `getByRole("img")` should use the `label` attribute, because the role is no longer an attribute.
- **`icons.json`** (`/v1/icons.json`, package `@vyhuit/tessera/icons.json`): every icon's `<svg>` markup, the same as `Tessera.icon(name)`, for build-time inlining.
- **Types** (TESS-58): `tessera.d.ts` (`/v1/tessera.d.ts`, package `types`) declares every `window.Tessera` function with its options and return values, the `<tess-*>` elements (`HTMLElementTagNameMap`), JSX attributes for React 18 (global JSX namespace) and Svelte (`svelteHTML`). `tessera-react.d.ts` adds the elements to React 19's JSX. `scripts/check.mjs` fails when an exported name or element is missing from the types, and type-checks fixtures against React 18 and 19.
- **Sheet adapters** (TESS-58): `TessSheet` for React (`adapters/react/TessSheet.tsx`) and Svelte 5 (`adapters/svelte/TessSheet.svelte`), served under `/v1/adapters/` and exported from the package. Controlled `open`, `onClose` only for user closes, portal/snippet content and footer, content kept through the exit animation, bar `actions`.
- **Menus closable from code** (TESS-58): `Tessera.menu()`'s Promise has `.close()`, and `{ signal }` takes an `AbortSignal`; both resolve `null`. Focus returns to the anchor only if it was inside the menu. `Tessera.contextMenu(el, items, { signal })`: aborting detaches and closes; the returned `detach()` also has `.close()`. `detach()` now also cancels a pending long-press.
- **Async sheet actions** (TESS-28): opt in with `busy: true` on an action or on the sheet. Tessera awaits `onClick`: all buttons locked, a spinner on the clicked one, Esc/backdrop/drag ignored. Resolved → closes (`closed` gets the value) unless `false` or `{ keepOpen: true }`; rejected → stays open with the message in an error banner (`role="alert"`). New `sheet.setError(message | null)` and `sheet.busy`.
  *Why opt-in:* an audit of every hub caller (cast, posa, reel, phim, hub-billing, llm-proxy, ops-console, shortcut, gym, play, keben, hub login pages) found handlers that return a Promise and expect the sheet to **stay open**: reel's asset/font/skill sheets (validation `return`, cancelled confirm, caught errors, “Check again”), hub-billing's `savePlan` (validation path resolves to a truthy toast handle), cast's “Copy” action. Closing on resolve by default would have closed those sheets, so the default (return value ignored) is unchanged.
- **Async confirm / prompt**: `Tessera.confirm({ onConfirm })` and `Tessera.prompt({ onConfirm(text) })` run the step with the buttons locked and a spinner, close with the usual value on success, and show a rejection inside the dialog (prompt: under the field).
- **Strings**: `error` (en + vi).
- **Catalog**: Sheet › Async actions (slow save, failing save, keep-open save), dialog “confirm (async)”, API tables for `signal`/`.close()`, `busy`, `setError`, `onConfirm`, icon SSR notes. `docs/frameworks.md`: SSR icons, adapters, menu signal, async actions, TypeScript.
- **Tests**: `tests/v18.spec.mjs` — React 18 `renderToString` + `hydrateRoot` after tessera.js with zero console errors, unchanged light DOM, icon sizes and the real accessibility tree; menu abort/close/focus; busy sheet slow/failing/keep-open, double-click, backward compatibility; dialog `onConfirm`; the React adapter end to end. Dev dependencies: react, react-dom, typescript, @types/react (18 + 19), svelte.
- **Server**: `deploy/nginx.conf` serves `.ts/.tsx/.svelte` under `/v1/` and `/releases/` as `text/plain` (nginx maps `.ts` to video).
- **Tests run in a pinned Playwright image** (TESS-60). The visual + behaviour suite runs in `mcr.microsoft.com/playwright:v<@playwright/test version>-noble`, and every baseline was regenerated there, so results do not depend on the machine's fonts (only the monospace code text changed). In the hub, `scripts/test-n100.sh` / `npm run test:n100` runs it on the build machine, and `scripts/release.sh` uses it, so no browser runs on the web server. `LOCAL_TESTS=1` keeps the old local run.

## 1.7.0 — 2026-12-18

- **Money input: `signed`** (`Tessera.money(input, { signed: true })` or `data-signed`). A leading “-” now counts only when the input is signed. In 1.6.x every money input accepted negative amounts. Phone number pads have no minus key, so pair a signed input with a ± toggle.
- **Large stepper** (`<tess-stepper size="lg">`): 52px buttons and a large number, for screens where the quantity is the focus (portions, servings).
- **Docs**: `docs/frameworks.md` explains how to use the Web Components and helpers from Svelte and React (binding, actions, cleanup), with migration notes for apps that have their own stepper or money input.

## 1.6.1 — 2026-12-18

- **Fix — long toasts overflowed phones.** The toaster's implicit grid track grew to the text, so a long message was wider than the screen and its end was cut off (seen in Posa at 412px). The track is now `minmax(0, 1fr)`. Long messages wrap onto up to 3 lines instead of being cut with an ellipsis, because a toast often carries an instruction. A one-line toast keeps its pill shape, and wrapped text gets soft corners. A regression test checks a long toast at 360px.

## 1.6.0 — 2026-12-18

Three building blocks that apps kept rebuilding: an input group, number entry, and an anchored menu.

- **Input group** (`tess-input-group`, `__input`, `__addon`; `--filled`, `--pill`, `--sm`, `--lg`): one bordered box with a leading icon or prefix, the input, and trailing units, icon buttons or a button. The focus ring, error state (`aria-invalid` on the input) and disabled state belong to the group. A `<textarea>` inside grows with its text up to `--tess-group-max` (160px), and the buttons stay at the bottom, so it works for chat and prompt composers. Two helpers need no setup: `data-tess-clear` (clears the input, hides while it is empty) and `data-tess-reveal` (password show/hide with `aria-pressed` and the eye icon kept in step). Covers search, prompt bars, amount + unit, password, URL + copy (TESS-19).
- **Search markup guard**: `class="tess-search"` put on the `<input>` itself now gets the search icon too. The documented wrapper form is unchanged.
- **`tess-input--num`**: tabular figures, right aligned, for amounts and quantities.
- **Stepper** (`<tess-stepper>` around `<input type="number" min max step>`): −/+ buttons that repeat while held (faster the longer you hold), clamp to `min`/`max`, disable at the ends and round to the step's decimals. ↑ ↓ work on the input. Buttons have 44px touch areas. Attributes `size="sm"` and `unit="kg"`; `.step(n)`, `.value`, `.valueAsNumber` (TESS-37).
- **Money input** (`Tessera.money(input, { locale, decimals, submitRaw })` or `data-tess-money`): groups digits as you type with `Intl.NumberFormat` and keeps the caret after the same digit. A typed `.` or `,` becomes the locale's decimal mark. Pasted `1.234.567 ₫` or `1,234.50` is read correctly. The plain number is in `input.dataset.value` and, by default, posted under the input's `name` through a hidden input (TESS-37).
- **PIN / one-time code** (`<tess-pin length="6">`): one real input over the cells, so paste, iOS/Android code autofill (`autocomplete="one-time-code"`) and screen readers work. Fires `complete`. `.error()` shakes (not under reduced motion), clears and keeps focus. Attributes `mask`, `pattern="alnum"`, `name`, `disabled` (TESS-37).
- **Menu** (`Tessera.menu(anchor, items, opts)` → chosen value or `null`): dropdown and overflow menus anchored to their button, kept inside the viewport and flipped above when there is more room. It uses the top layer (Popover API), so it also works inside an open sheet or dialog. On phones the same list opens in a bottom sheet. Items take icons, hints, `checked`, `danger`, `disabled`, group headings and separators. Keyboard: ↑ ↓, Home/End, typeahead, Enter, and Esc (focus returns to the button). Calling it again on the same button closes it (TESS-35).
- **Context menu** (`Tessera.contextMenu(el, items | (event) => items, { onSelect })`): right-click on desktop, long-press on touch. It handles Android, which also fires `contextmenu` on a long-press. Returns `detach()` (TESS-35).
- **Strings**: `decrease`, `increase`, `code` (en + vi).
- **Tests**: `tests/forms.spec.mjs` covers clear/reveal, stepper clamping and hold-to-repeat, money caret, paste and Vietnamese grouping, PIN paste/autofill and error, and menu placement, keyboard, toggle, light dismiss, right-click, long-press and use inside a sheet. New visual snapshots: `input-group`, `number`, `menu-open`.
- **Stable visual baselines**: each catalog stage is moved onto a whole pixel (with a margin, not a transform) before it is captured. Adding or changing a section no longer re-antialiases every snapshot below it. All component baselines were regenerated once; compared with the old ones they differ only at anti-aliased edges.

## 1.5.0 — 2026-12-16

App structure, media and progress components, five style presets, a layouts gallery, and a machine-readable catalog for AI agents. Every addition is phone-safe by construction, and a new 360px test checks every catalog page and every layout in every style.

- **Phone-safe app shell** (`tess-shell` on `<body>`): a grid whose columns are all `minmax(0, 1fr)`, so one wide row (app bar actions, a code block, a tab strip) can no longer make the page wider than the phone. `tess-shell--fixed` makes the shell one screen tall with only the main area scrolling (editors, chat). Add `tess-shell__side` with a `tess-nav` to get a **sidebar** from 1000px; a `tess-tabbar--auto` stays visible until the sidebar shows.
- **Vertical nav** (`tess-nav`, `__item`, `__label`, `__count`).
- **Workspace** (`<tess-workspace>`): a work surface plus one inspector panel with tabs. The panel sits on the right from 900px (`side="left"` moves it) and docks under the canvas on phones, where tapping the open tab again collapses it. It fires `tess-resize` when the main area changes size, so canvases can re-measure. Also `.collapsed` and `.tab` from code. Documented in Patterns with the three-layer rule.
- **Toolbar** (`tess-toolbar`, `--float`, `--bottom`, `--plain`, `__sep`): a row of tools that scrolls sideways instead of overflowing.
- **Split view** (`tess-split`, `__list`, `__detail`, `__back`): list and detail side by side from 900px, one pane at a time on phones (`data-view="list|detail"`).
- **Tabs behaviour** for plain `role="tablist"` markup: click, arrow keys, Home/End, roving focus, panels toggled with `hidden`. Fires `tess-tab` with `detail.reselect`. API: `Tessera.selectTab()`, `Tessera.initTabs()`. `.tess-tabs > [role="tab"]` is styled like `.tess-tabs__item`.
- **Range slider** (`tess-range`, `--sm`) with a filled track, a 24px thumb and a 44px touch area. `tess-range-field` adds a label and a live value or number input. Call `Tessera.syncRange(el)` after setting `.value` from code.
- **Media player** (`<tess-player>`): play/pause, seek and time. It binds an `<audio>`/`<video>` (`for="id"`), or any controller shaped like `{ paused, play(), pause(), currentTime, duration }`, or runs in manual mode (`update({ time, duration, playing })`). Events `tess-toggle` and `tess-seek`; keys Space/K/J/L; `precision` attribute; extra controls slot. `tess-player--stage` is the dark variant for use over media.
- **Data table** (`tess-table` in `tess-table-wrap`): scrolls inside its card, sticky header, numeric columns (`td.tess-num`), sortable headers (`aria-sort`), hover and selected rows, `--compact`.
- **Progress ring** (`tess-ring`, tones, `--sm`/`--lg`), **progress dots** (`tess-dots`), **steps** (`tess-steps`, `tess-step`, `is-done`, `aria-current="step"`, `is-bad`, `--vertical` timeline).
- **Icon buttons**: `tess-icon-btn--accent` (primary icon action: send, record, add), `--lg`, and a disabled state.
- **Responsive visibility**: `tess-hide-phone` and `tess-only-phone`, at the same 760px breakpoint as the tab bar.
- **`tess-page-head` wraps** on narrow screens instead of overflowing.
- **36 new icons**: play, pause, skip-back, skip-forward, video, film, volume, volume-off, camera, undo, redo, move, rotate, flip-horizontal, crop, zoom-in, zoom-out, maximize, minimize, sidebar, menu, filter, sort, eye-off, bell, mail, send, paperclip, map-pin, tag, folder, file, bookmark, share, flag, cart, pin.
- **Style presets** (`data-tess-style` on `<html>` or any element): **classic** (paper, serif headings, hairlines), **bold** (neo-brutalist: ink outlines, hard shadows), **soft** (rounded pastel, diffuse shadows) and **minimal** (monochrome, flat). **Modern** is the base look. They are defined as token overrides in `src/tokens/styles.json` (shipped as `/v1/styles.json`), and every one passes the same WCAG AA contrast checks as the base. API: `Tessera.style.set(name)`, `.get()`, `.list`.
- **New tokens**: `font.display` and `weight.display` (headings now use them, so styles can switch to a serif), `size.panel`, `size.panel-phone` and `size.sidenav`.
- **Layouts gallery** (`/layouts`): 14 complete, live pages built only from Tessera. They are an admin dashboard, an inbox (list + detail), an editor workspace, settings, chat, kanban, watch & listen, a landing page, pricing, an article, a gallery, a feed, sign-in and checkout. Each one previews in any style, at desktop or phone size, and can be opened or copied.
- **For AI agents**: `/manifest.json` lists every component and pattern with its summary and exact example HTML, plus the layouts (full HTML), styles, icons and house rules. `/llms.txt` is the short version.
- **Docs**: the Patterns page explains the `hidden` attribute rule (Tessera's `[hidden]` always wins; remove the attribute to show an element) and the phone-safe rules.
- **Checks**: `scripts/check.mjs` now rejects a bare `fr` grid column in component CSS and checks contrast for every style preset. New Playwright tests cover 360px overflow (every page × every style), tabs, the workspace on desktop and phone, the player, style presets and the manifest.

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
