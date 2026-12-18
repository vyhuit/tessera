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

## TypeScript

Tessera ships no `.d.ts` yet. Declare what you use:

```ts
declare global {
  interface Window { Tessera: any }
  const Tessera: any;
}
```
