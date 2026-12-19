# Using Tessera from Svelte and React

Tessera is plain CSS plus Web Components and a few helpers on `window.Tessera`. Frameworks use it as they would any
custom element. This page covers the parts that are not obvious: two-way binding, helpers that take an element,
cleanup, and moving an app's own controls over to Tessera.

Load Tessera once, before your app's script, from the same origin (see the catalog's *Start* page):

```html
<link rel="stylesheet" href="/tessera/tessera.css">
<script src="/tessera/tessera.js" defer></script>
```

`tessera.js` is a classic script, so `window.Tessera` exists by the time `DOMContentLoaded` fires. In SvelteKit/Vite
apps that render on the server, call Tessera only in the browser (`onMount`, actions, event handlers), never during SSR.

## Server rendering and `<tess-icon>` (1.8)

Write `<tess-icon name="…">` in server-rendered markup as is (Next.js, SvelteKit, Astro). Since 1.8 the element draws
its `<svg>` into an open shadow root and never touches its own children or attributes, so when React or Svelte
hydrates it finds exactly the HTML it rendered. Before 1.8 the icon wrote the `<svg>` into its light DOM before
hydration and React threw error #418 (“hydration failed”), which is why some apps rendered icons only after hydration.
That workaround can go: render `<tess-icon>` directly.

- Size: CSS on the element (`tess-icon { width: 18px; height: 18px }`); every Tessera rule already targets the host.
- Colour: `color` on the element or a parent (the drawing uses `currentColor`).
- Restyling the drawing: `tess-icon::part(svg)` or `--tess-icon-stroke` (stroke width). A rule like `tess-icon svg {…}`
  in app CSS no longer reaches the drawing: move it to `tess-icon::part(svg)`.
- Accessibility: `label="…"` makes it an image with that name, no label hides it from screen readers. This goes
  through `ElementInternals`, not attributes (React's dev build warns about attributes the server didn't send).
  Testing tools that compute roles from attributes (Playwright `getByRole`, Testing Library) don't see that role:
  find a labelled icon by its `label` attribute in tests.
- Build-time inlining (no JS at all): `/v1/icons.json` (package: `@vyhuit/tessera/icons.json`) maps each name to the
  same `<svg>` markup as `Tessera.icon(name)`.
- React 18: write `class`, not `className`, on `<tess-*>` elements (React 18 renders `className` as a literal
  attribute on custom elements; React 19 handles both).

`<tess-stepper>`, `<tess-pin>`, `<tess-segmented>` and `<tess-player>` still add their own children (buttons, an
input), so in SSR React render them after hydration for now.

## Stepper: `<tess-stepper>`

The element wraps a real `<input type="number">`. Its −/+ buttons fire ordinary `input` events (and `change` when a
press ends), so normal binding works:

```svelte
<script>
  let qty = $state(1);
</script>

<tess-stepper size="lg">
  <input type="number" min="0.5" max="20" step="0.5" bind:value={qty} aria-label="Portions">
</tess-stepper>
```

```jsx
// React: controlled inputs listen to the native "input" event through onChange
<tess-stepper unit="kg">
  <input type="number" min={0} max={300} step={2.5} value={kg} onChange={(e) => setKg(e.target.valueAsNumber)} aria-label="Weight" />
</tess-stepper>
```

Values are clamped to `min`/`max` and rounded to the step's decimals. `size="sm" | "lg"` and `unit="…"` are attributes.

**Moving a hand-made −/+ over.** A pattern like
`<button onclick={() => qty = Math.max(0.5, qty - 0.5)}>−</button> {qty} <button …>+</button>` becomes the stepper above:
`min`, `max` and `step` replace the `Math.max/min` arithmetic. Hold-to-repeat, disabled ends, keyboard ↑ ↓, 44px
touch targets and the screen-reader labels then come with it. Keep the label outside (`aria-label` or
`aria-labelledby`). A number shown big as the focus of a screen maps to `size="lg"`.

## Money input: `Tessera.money()`

The helper formats the `<input>` itself and keeps the caret in place, so the framework must **not** also write
`value` on every keystroke. Use an action (Svelte) or a ref (React), and read the plain number from the
`input` event's `target.dataset.value`:

```svelte
<script>
  // a reusable action
  function money(node, opts) {
    const m = Tessera.money(node, { submitRaw: false, ...opts });
    return { destroy: () => m.destroy() };
  }
  let amount = $state(null);          // number | null
</script>

<input class="tess-input tess-input--num" use:money={{ signed: false }} value="1500000"
       oninput={(e) => (amount = e.currentTarget.dataset.value === "" ? null : Number(e.currentTarget.dataset.value))}>
```

```jsx
function MoneyInput({ onValue, signed = false, defaultValue }) {
  const ref = useRef(null);
  useEffect(() => { const m = Tessera.money(ref.current, { submitRaw: false, signed }); return () => m.destroy(); }, [signed]);
  return <input ref={ref} className="tess-input tess-input--num" defaultValue={defaultValue}
                onInput={(e) => onValue(e.currentTarget.dataset.value === "" ? null : Number(e.currentTarget.dataset.value))} />;
}
```

Set a value from code with the controller: `m.set(1234567)` (it formats and fires nothing). Options: `locale`
(default from `<html lang>`), `decimals`, `signed`, `submitRaw`.

**Moving a hand-made money field over.** A component that binds a digits-only string and re-renders a grouped
display on every keystroke maps like this:

| Before | Tessera |
|---|---|
| `bind:value` = digits-only string | `dataset.value` = plain number as a string (`""` when empty) |
| `signed` prop (allow a leading “-”) | `signed: true` |
| caret jumps to the end on reformat | caret stays after the same digit |
| form posts a separate hidden input | `submitRaw: true` moves the input's `name` to a hidden input with the plain number, or keep your own hidden input and use `submitRaw: false` |
| `inputmode="numeric"` | set automatically (`decimal` when `decimals > 0`) |

Signed amounts on phones: number pads have no minus key, so keep a ± toggle next to the field and call
`m.set(-m.value)`.

## PIN: `<tess-pin>`

```svelte
<tess-pin length="6" name="code" oncomplete={(e) => verify(e.detail.value)} bind:this={pin}></tess-pin>
<!-- wrong code: pin.error() shakes, clears and keeps focus -->
```

In React 19 custom-element events work as `oncomplete`; in older React add the listener in an effect.

## Menu and dialogs

`Tessera.menu(anchor, items)`, `Tessera.confirm()`, `Tessera.sheet()` and friends are plain functions that return
Promises. Call them from event handlers. They build their own DOM in the top layer, so no component is needed:

```svelte
<button class="tess-icon-btn" aria-label="More" onclick={async (e) => {
  const v = await Tessera.menu(e.currentTarget, [{ label: "Rename", value: "rename", icon: "edit" }, "-", { label: "Delete", value: "delete", icon: "trash", danger: true }], { align: "end" });
  if (v === "delete" && await Tessera.confirm({ title: "Delete?", tone: "danger" })) remove();
}}><tess-icon name="more"></tess-icon></button>
```

`Tessera.contextMenu(el, items)` returns a `detach()` function. Call it in the action's `destroy` or the effect's
cleanup.

**Closing a menu from code (1.8).** The Promise `Tessera.menu()` returns also has `.close()`, and the options take an
`AbortSignal`. Either one resolves the Promise with `null`. Focus goes back to the anchor only if it was inside the
menu, so closing never steals focus from where the user went. Use it when the component that opened the menu
unmounts or the route changes:

```jsx
useEffect(() => {
  const ac = new AbortController();
  const off = Tessera.contextMenu(ref.current, items, { signal: ac.signal, onSelect: run });
  return () => ac.abort();          // detaches the listeners and closes a menu that is still open
}, []);

const m = Tessera.menu(button, items);   // later: m.close()
```

`contextMenu()`'s `detach()` keeps its old meaning; `detach.close()` closes a menu it opened.

## Sheet components: `TessSheet` for React and Svelte (1.8)

`Tessera.sheet()` builds the `<dialog>` (Esc, backdrop tap, drag to dismiss, focus trap, scroll lock, keyboard
avoidance). The adapters render your framework's content inside it, so state, context and events keep working.
They ship as source: copy the file into your app (`/v1/adapters/react/TessSheet.tsx`,
`/v1/adapters/svelte/TessSheet.svelte`), or import them from the package (`@vyhuit/tessera/react/TessSheet`,
`@vyhuit/tessera/svelte/TessSheet.svelte`; Next.js needs `transpilePackages: ["@vyhuit/tessera"]` for the `.tsx`).

```jsx
// React (18 and 19)
const [open, setOpen] = useState(false);
<TessSheet open={open} onClose={() => setOpen(false)} title="Edit app" tall
           footer={<button className="tess-btn tess-btn--block" onClick={save}>Save</button>}>
  <AppForm />
</TessSheet>
```

```svelte
<!-- Svelte 5 -->
<TessSheet bind:open title="Edit app">
  <AppForm />
  {#snippet footer()}<button class="tess-btn tess-btn--block" onclick={save}>Save</button>{/snippet}
</TessSheet>
```

- `open` is controlled (Svelte: bindable). The user closing the sheet calls `onClose` / `onclose`; setting `open`
  to false from code closes it without calling it.
- The content stays mounted during the exit animation, then unmounts.
- Props: `title`, `footer`, `actions` (Tessera bar actions, including `busy`), `side`, `tall`, `dismissible`,
  `busy`, `className`/`class`, `bodyClassName`/`bodyClass` (default `tess-stack`), `sheetRef` / `bind:sheet` (the
  Tessera sheet, e.g. for `setError`).
- Both wait for `tessera.js` if the framework starts first.

## Async actions in sheets and dialogs (1.8)

Opt in with `busy: true` on an action (or on the whole sheet). Tessera then awaits what `onClick` returns: every
button is locked and the clicked one spins (no double saves); Esc, backdrop and drag do nothing meanwhile. Resolved →
the sheet closes (`sheet.closed` resolves with the value), unless it resolved to `false` or `{ keepOpen: true }`.
Rejected → the sheet stays open and shows the error's message in a banner above the content. Without `busy`, return
values are still ignored. `sheet.close()` from inside the handler still works.

```js
Tessera.sheet({ title: "Rename", content: form, actions: [
  { label: "Save", busy: true, onClick: async () => { await api.rename(id, form.name.value); toast("Saved"); } },
] });
// your own validation message in the same place:  sheet.setError("Name is required")  ·  sheet.setError(null)
```

Dialogs take `onConfirm`: `Tessera.confirm({ title: "Delete?", tone: "danger", onConfirm: () => api.delete(id) })`
resolves `true` once the delete succeeded, and shows the error inside the dialog when it fails. `Tessera.prompt`
passes the validated text to `onConfirm(text)` and shows a rejection under the field.

**Moving hand-made busy code over.** A handler that disables its own buttons, catches errors into a toast and calls
`sh.close()` at the end becomes `busy: true` + a plain `async` function that throws on failure. Keep an early
`return false` (or `{ keepOpen: true }`) for “not done yet” paths such as a validation message.

## TypeScript (1.8)

`tessera.d.ts` types every function on `window.Tessera` (options and return values) and every `<tess-*>` element:
`document.createElement("tess-pin")` returns a `TessPinElement`, JSX and Svelte markup check attribute names.

- Package install: `import "@vyhuit/tessera"` picks the types up (or add `"@vyhuit/tessera"` to `compilerOptions.types`).
- CDN / same-origin proxy: save `/v1/tessera.d.ts` into your app (e.g. `src/tessera.d.ts`). It is a plain global
  declaration file with no imports.
- React 18 and Svelte: nothing else. React 19 removed the global JSX namespace: also add `/v1/tessera-react.d.ts`
  (package: `"@vyhuit/tessera/react-types"` in `types`).
- Remove your own `interface Window { Tessera… }` declarations: two different types for the same property clash.

`scripts/check.mjs` fails when a name exported on `window.Tessera` or a `<tess-*>` element is missing from the file,
and type-checks fixtures against React 18 and React 19 types.
