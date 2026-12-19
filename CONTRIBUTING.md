# Contributing to Tessera

## Ground rules

1. **Tokens are the law.** CSS in `src/css/` never hard-codes colours, sizes or spacing; use only `var(--tess-*)`. `scripts/check.mjs` rejects hard-coded colours. If you need a new value, add a token to `src/tokens/tokens.json` first.
2. **Solve the class of problem, not the case.** Tessera is shared by every app, so it never gets a fix shaped like one screen (`.posa-camera-select`, "a button for the library card"). When an app hits a gap, name the general need behind it and build that: a size scale for every control, not one small select; an input group with leading/trailing slots, not a chat box; a disclosure, not "the Body section". Ask "which other apps would use this, and in what form?" before writing the API, and design for those uses too. Requests and tasks are written the same way: the app case goes in *Context*, the general capability goes in the title and *To do*.
3. **The two-app rule.** If one app needs something, build it in that app (on top of the tokens). When a second app needs it, move it into Tessera and generalise the API. Purely domain-specific pieces (a bespoke chart, a game board, a 3D body map) stay out of the core, but the layout and controls around them belong in Tessera.
4. **Every component must meet these standards** (it isn't done until it does):
   - light + dark (colour tokens only), works well in iOS Safari, touch targets ≥ 44px, inputs ≥ 16px
   - WCAG 2.1 AA: contrast, keyboard, visible focus, correct `aria-*`
   - user-facing text goes through `t()` (`src/js/util.js`), with both `en` and `vi` strings
   - a demo in the catalog (`site/pages/components.html`, inside a `<div class="demo">…</div><!--/demo-->` block)
   - a visual snapshot in `tests/visual.spec.mjs` (add the section id to `SECTIONS`)
   - an entry in `CHANGELOG.md`
5. **Prefixes.** Classes `tess-<block>__<element>--<modifier>`, elements `<tess-…>`, variables `--tess-<group>-<name>`, events `tess-…` (controls use plain `change`).
6. **No breaking changes within a major.** Renaming/removing a class, changing behaviour or changing a return value is a major change. To remove something: mark it *deprecated* (a one-time `console.warn`) for at least one minor release, then remove it in the next major with an upgrade guide in the CHANGELOG.

## Versioning

| Type | When | Reaches apps |
|---|---|---|
| patch `1.0.x` | fixes for wrong rendering/behaviour | `/v1/` immediately |
| minor `1.x.0` | new components/tokens/variants | `/v1/` immediately |
| major `x.0.0` | breaking (see above) | new `/v2/`, apps opt in |

## Workflow

1. New branch → change `src/` + the `site/` demo + tests.
2. Tests: baselines are rendered by the official Playwright image pinned to the `@playwright/test` version (`mcr.microsoft.com/playwright:v<ver>-noble`). Other OS/browser builds render fonts differently, so run the suite in that image. In the hub: `npm run test:n100` runs it on the build machine (pc-n100, never the web server), and `npm run test:n100:update` handles an intentional UI change. Elsewhere: `docker run --rm -v "$PWD":/src -w /src mcr.microsoft.com/playwright:v<ver>-noble sh -c 'npm ci && npx playwright test'`. **Review the new snapshots** before committing.
3. Bump `version`, add a `CHANGELOG.md` entry, `npm run build`, commit `dist/` too.
4. Merge to `main` → on the server run `bash scripts/release.sh` → `git push --tags`.
5. If something breaks after a release → `bash scripts/release.sh rollback <previous version>` (every `/v1/` app gets it back immediately), then fix forward.
