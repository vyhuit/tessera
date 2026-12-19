// ── Number entry and input-group helpers: <tess-stepper>, Tessera.money(), <tess-pin>, data-tess-clear, data-tess-reveal ──

const decimalsOf = (n) => { const s = String(n); const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; };
const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
// Write an input's value through the prototype setter. React tracks writes to the instance's .value, so a plain write
// followed by an "input" event never reaches a controlled input's onChange (1.9).
const NATIVE_VALUE = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
const setValue = (input, v) => NATIVE_VALUE.call(input, v);

// Press and hold repeats: first repeat after 400ms, then faster (120ms → 40ms)
function holdRepeat(btn, step) {
  let timer = 0, n = 0;
  const stop = () => { clearTimeout(timer); timer = 0; };
  const tick = () => { if (btn.disabled) return stop(); step(); n++; timer = setTimeout(tick, Math.max(40, 120 - n * 8)); };
  btn.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || btn.disabled) return;
    btn.setPointerCapture?.(e.pointerId);
    n = 0; step(); btn._held = true;
    timer = setTimeout(tick, 400);
  });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) btn.addEventListener(ev, stop);
  // Keyboard / assistive tech: a click without a pointerdown before it
  btn.addEventListener("click", () => { if (btn._held) { btn._held = false; return; } step(); });
}

// <tess-stepper [size="sm"] [unit="kg"]><input type="number" min max step value aria-label></tess-stepper>
// Adds −/+ buttons. Values are clamped to min/max and rounded to the step's decimals. The input fires "input" on
// each step and "change" when a press ends, like typing. .value / .valueAsNumber proxy the input.
// Server rendering (1.9): render the buttons (and unit) yourself and the element only wires them up — no node is
// added, no attribute set while the markup matches the value (`disabled` on − at min / + at max):
//   <tess-stepper unit="kg">
//     <button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Decrease"><tess-icon name="minus"></tess-icon></button>
//     <input type="number" inputmode="decimal" name="kg" min="0" max="300" step="2.5" value="40" aria-label="Weight">
//     <span class="tess-stepper__unit" aria-hidden="true">kg</span>
//     <button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Increase"><tess-icon name="plus"></tess-icon></button>
//   </tess-stepper>
// The value is submitted by the <input> (give it a `name`).
class TessStepper extends HTMLElement {
  connectedCallback() { if (!this._ready) whenParsed(this, () => this.#init()); }
  #init() {
    if (this._ready || !this.isConnected) return;
    const input = this.querySelector("input");
    if (!input) return;
    this._ready = true;
    this.input = input;
    const own = [...this.children].filter((c) => c.classList.contains("tess-stepper__btn"));
    const wire = (b, dir) => {
      holdRepeat(b, () => this.step(dir));
      b.addEventListener("pointerup", () => fire(input, "change"));
      return b;
    };
    if (own.length >= 2) {
      // Server markup: first button is −, last is +
      this.dec = wire(own[0], -1); this.inc = wire(own[own.length - 1], 1);
    } else {
      if (!input.hasAttribute("inputmode")) input.inputMode = decimalsOf(input.step || 1) ? "decimal" : "numeric";
      const mk = (dir) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tess-stepper__btn"; b.tabIndex = -1;   // the input owns keyboard focus (↑ ↓)
        b.setAttribute("aria-label", t(dir < 0 ? "decrease" : "increase"));
        b.innerHTML = icon(dir < 0 ? "minus" : "plus");
        return wire(b, dir);
      };
      this.dec = mk(-1); this.inc = mk(1);
      input.before(this.dec);
      input.after(this.inc);
      const unit = this.getAttribute("unit");
      if (unit) { const u = document.createElement("span"); u.className = "tess-stepper__unit"; u.textContent = unit; u.setAttribute("aria-hidden", "true"); this.inc.before(u); }
    }
    input.addEventListener("input", () => this.#sync());
    input.addEventListener("change", () => { this.#clampInput(); this.#sync(); });
    input.addEventListener("keydown", (e) => {
      // type="text" inputs get ↑ ↓ too
      if (input.type === "number" || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault(); this.step(e.key === "ArrowUp" ? 1 : -1); fire(input, "change");
    });
    this.#sync();
  }
  #num(attr, def) { const v = parseFloat(this.input.getAttribute(attr)); return Number.isFinite(v) ? v : def; }
  get min() { return this.#num("min", -Infinity); }
  get max() { return this.#num("max", Infinity); }
  get stepSize() { const s = this.#num("step", 1); return s > 0 ? s : 1; }
  get valueAsNumber() { const v = parseFloat(String(this.input.value).replace(",", ".")); return Number.isFinite(v) ? v : null; }
  get value() { return this.input?.value ?? ""; }
  set value(v) { setValue(this.input, v); this.#clampInput(); this.#sync(); }
  #fmt(v) { return String(Number(v.toFixed(Math.max(decimalsOf(this.stepSize), decimalsOf(this.min === -Infinity ? 0 : this.min))))); }
  #clampInput() {
    const v = this.valueAsNumber;
    if (v == null) return;
    const c = Math.min(this.max, Math.max(this.min, v));
    if (c !== v) setValue(this.input, this.#fmt(c));
  }
  // Move by n steps (n = 1, -1, 5…). Returns the new value.
  step(n = 1) {
    const cur = this.valueAsNumber ?? (n > 0 ? Math.max(this.min, 0) - this.stepSize : Math.min(this.max, 0) + this.stepSize);
    const next = Math.min(this.max, Math.max(this.min, cur + n * this.stepSize));
    if (next !== this.valueAsNumber) { setValue(this.input, this.#fmt(next)); fire(this.input, "input"); }
    this.#sync();
    return next;
  }
  #sync() {
    const v = this.valueAsNumber;
    setFlag(this.dec, "disabled", this.input.disabled || (v != null && v <= this.min));
    setFlag(this.inc, "disabled", this.input.disabled || (v != null && v >= this.max));
  }
}

// ── Money / grouped number input ──
// const m = Tessera.money(input, { locale, decimals = 0, signed = false, submitRaw = true })
// Groups digits as you type (1234567 → 1,234,567 or 1.234.567 in vi), keeps the caret after the same digit,
// accepts pasted "1.234.567 ₫" or "1,234.50". A leading "-" counts only with signed (balances, adjustments).
// m.value → number | null; m.set(n); m.destroy().
// With submitRaw, the input's name moves to a hidden input that holds the plain number, so forms post 1234567.
// Markup shortcut: <input class="tess-input tess-input--num" data-tess-money data-decimals="2" data-signed>.
function numberSymbols(locale) {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  return { group: parts.find((p) => p.type === "group")?.value ?? ",", decimal: parts.find((p) => p.type === "decimal")?.value ?? "." };
}
function money(input, { locale, decimals, signed, submitRaw = true } = {}) {
  if (input._tessMoney) return input._tessMoney;
  locale = locale || input.dataset.locale || (document.documentElement.lang || "en").replace(/^vi$/i, "vi-VN");
  decimals = decimals ?? (input.dataset.decimals != null ? +input.dataset.decimals : 0);
  signed = signed ?? ("signed" in input.dataset);
  const { group, decimal } = numberSymbols(locale);
  const fmtInt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: true });
  input.inputMode = decimals ? "decimal" : "numeric";
  input.autocomplete = input.autocomplete || "off";
  let hidden = null;
  if (submitRaw && input.name) {
    hidden = Object.assign(document.createElement("input"), { type: "hidden", name: input.name });
    input.removeAttribute("name");
    input.after(hidden);
  }
  // Text → { int: "1234567", frac: "5" | null, neg }. While typing (strict) only the locale's decimal mark counts.
  // Pasted or initial text (loose): the last "." or "," is the decimal mark when at most `decimals` digits follow it
  // and it is not a thousands group (so a pasted "1.234.567 ₫" is one number and "1,234.50" keeps its cents).
  const parse = (s, loose = false) => {
    s = String(s ?? "");
    const neg = signed && /^\s*-/.test(s);
    let int = s, frac = null;
    if (decimals) {
      let idx = s.lastIndexOf(decimal);
      if (loose) {
        const j = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
        const after = s.slice(j + 1).replace(/\D/g, "");
        const many = s.split(s[j]).length > 2;
        idx = j >= 0 && !many && after.length <= decimals ? j : (s[j] === decimal ? j : -1);
      }
      if (idx >= 0) { int = s.slice(0, idx); frac = s.slice(idx + 1).replace(/\D/g, "").slice(0, decimals); }
    }
    return { int: int.replace(/\D/g, "").replace(/^0+(?=\d)/, ""), frac, neg };
  };
  const render = ({ int, frac, neg }) => {
    if (!int && frac == null) return neg ? "-" : "";
    const g = fmtInt.format(BigInt(int || "0"));
    return (neg ? "-" : "") + g + (frac != null ? decimal + frac : "");
  };
  const toNumber = (p) => (p.int || p.frac ? Number(`${p.neg ? "-" : ""}${p.int || "0"}.${p.frac || "0"}`) : null);
  const update = (e) => {
    // A typed "." or "," (phone keypads offer only one of them) becomes the locale's decimal mark
    if (decimals && e?.inputType === "insertText" && (e.data === "." || e.data === ",") && e.data !== decimal) {
      const c = input.selectionStart ?? input.value.length;
      input.value = input.value.slice(0, c - 1) + decimal + input.value.slice(c);
      input.setSelectionRange?.(c, c);
    }
    const before = input.value, caret = input.selectionStart ?? before.length;
    // Count significant characters (digits + the decimal mark) before the caret, then put the caret back after the same count
    const sig = (str) => (str.match(new RegExp(`[\\d${decimal === "." ? "\\." : decimal}]`, "g")) || []).length;
    const keep = sig(before.slice(0, caret));
    const p = parse(before, e?.inputType === "insertFromPaste" || e?.inputType === "insertReplacementText" || e === "loose");
    const after = render(p);
    if (after !== before) {
      input.value = after;
      let pos = 0, seen = 0;
      while (pos < after.length && seen < keep) { if (/\d/.test(after[pos]) || after[pos] === decimal) seen++; pos++; }
      if (document.activeElement === input) input.setSelectionRange(pos, pos);
    }
    const n = toNumber(p);
    input.dataset.value = n == null ? "" : String(n);
    if (hidden) hidden.value = input.dataset.value;
    return n;
  };
  input.addEventListener("input", update);
  const api = {
    input,
    get value() { const v = input.dataset.value; return v === "" || v == null ? null : Number(v); },
    set(n) {
      if (n == null || n === "" || !Number.isFinite(+n)) input.value = "";
      else { const [i, f] = Math.abs(+n).toFixed(decimals).split("."); input.value = render({ int: i, frac: decimals && f && +f ? f.replace(/0+$/, "") : null, neg: signed && +n < 0 }); }
      update("loose");
      return api;
    },
    format: (n) => (n == null ? "" : render({ int: String(Math.trunc(Math.abs(n))), frac: null, neg: n < 0 })),
    destroy() { input.removeEventListener("input", update); if (hidden) { input.name = hidden.name; hidden.remove(); } delete input._tessMoney; },
  };
  input._tessMoney = api;
  api.set(input.value ? toNumber(parse(input.value, true)) : null);
  return api;
}

// ── <tess-pin length="6" [name] [mask] [pattern="digits|alnum"] [disabled]> ──
// One real <input> sits over the cells, so paste, iOS/Android one-time-code autofill and screen readers all work.
// Fires "input" on each change and "complete" (detail.value) when every cell is filled.
// .value, .clear(), .error() (shake + clear, no shake with reduced motion), .focus().
// Server rendering (1.9): render the cells and the input yourself; the element then adds nothing and, while the
// input is empty and not focused, writes nothing (the active-cell mark is only painted while the input has focus):
//   <tess-pin length="6">
//     <span class="tess-pin__cell" aria-hidden="true"></span> ×6
//     <input type="text" name="code" autocomplete="one-time-code" inputmode="numeric" pattern="\d{6}"
//            spellcheck="false" autocapitalize="characters" aria-label="Verification code">
//   </tess-pin>
// The code is submitted by the <input> (give it a `name`).
class TessPin extends HTMLElement {
  static get observedAttributes() { return ["disabled"]; }
  connectedCallback() { if (!this._ready) whenParsed(this, () => this.#init()); }
  #init() {
    if (this._ready || !this.isConnected) return;
    this._ready = true;
    const n = Math.max(1, Math.min(12, parseInt(this.getAttribute("length"), 10) || 6));
    this.len = n;
    this.alnum = this.getAttribute("pattern") === "alnum";
    const own = [...this.children].find((c) => c.tagName === "INPUT");
    if (own) {
      // Server markup: use the cells and the input as rendered
      this.input = own;
      this.cells = [...this.children].filter((c) => c.classList.contains("tess-pin__cell"));
    } else {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.autocomplete = "one-time-code";
      inp.inputMode = this.alnum ? "text" : "numeric";
      // No maxLength: a pasted "123-456" or "12 34 56" is longer than the code until it is cleaned
      inp.spellcheck = false;
      inp.autocapitalize = "characters";
      if (!this.alnum) inp.pattern = `\\d{${n}}`;
      if (this.hasAttribute("name")) inp.name = this.getAttribute("name");
      inp.setAttribute("aria-label", this.getAttribute("aria-label") || this.getAttribute("label") || t("code"));
      this.input = inp;
      this.cells = Array.from({ length: n }, () => { const c = document.createElement("span"); c.className = "tess-pin__cell"; c.setAttribute("aria-hidden", "true"); return c; });
      this.replaceChildren(...this.cells, inp);
    }
    const inp = this.input;
    inp.addEventListener("input", () => this.#onInput());
    inp.addEventListener("focus", () => this.#paint());
    inp.addEventListener("blur", () => this.#paint());
    // Keep the caret at the end: cells are filled left to right
    inp.addEventListener("select", () => { const l = inp.value.length; if (inp.selectionStart !== l) inp.setSelectionRange(l, l); });
    this.attributeChangedCallback();
    this.#paint();
  }
  attributeChangedCallback() { if (this.input) setFlag(this.input, "disabled", this.hasAttribute("disabled")); }
  #clean(v) { return String(v).toUpperCase().replace(this.alnum ? /[^0-9A-Z]/g : /\D/g, "").slice(0, this.len); }
  #onInput() {
    const v = this.#clean(this.input.value);
    if (v !== this.input.value) this.input.value = v;
    this.removeAttribute("aria-invalid");
    this.#paint();
    if (v.length === this.len && v !== this._done) {
      this._done = v;
      this.dispatchEvent(new CustomEvent("complete", { bubbles: true, detail: { value: v } }));
    } else if (v.length < this.len) this._done = null;
  }
  #paint() {
    const v = this.input.value, mask = this.hasAttribute("mask"), focused = document.activeElement === this.input;
    const last = Math.min(this.len, this.cells.length) - 1;
    this.cells.forEach((c, i) => {
      setText(c, v[i] ? (mask ? "•" : v[i]) : "");
      // classList.toggle(name, false) on an element without a class attribute leaves it without one: no write
      if (c.classList.contains("is-filled") !== i < v.length) c.classList.toggle("is-filled", i < v.length);
      const active = focused && i === Math.min(v.length, last);
      if (c.classList.contains("is-active") !== active) c.classList.toggle("is-active", active);
    });
  }
  get value() { return this.input?.value ?? ""; }
  set value(v) { this.input.value = this.#clean(v); this._done = null; this.#onInput(); }
  clear() { this.input.value = ""; this._done = null; this.#paint(); return this; }
  focus() { this.input?.focus(); }
  error() {
    this.setAttribute("aria-invalid", "true");
    this.classList.remove("is-shaking");
    void this.offsetWidth;
    this.classList.add("is-shaking");
    setTimeout(() => this.classList.remove("is-shaking"), 400);
    this.clear(); this.focus();
    this.setAttribute("aria-invalid", "true");
    return this;
  }
}

// ── Input-group helpers (event delegation, no setup) ──
// <button data-tess-clear> clears the input in the same group (hidden while the input is empty).
// <button data-tess-reveal aria-label="Show password"> toggles type password ⇄ text, aria-pressed, eye ⇄ eye-off.
const groupInput = (btn) => btn.closest(".tess-input-group")?.querySelector(".tess-input-group__input");
document.addEventListener("click", (e) => {
  const clr = e.target.closest?.("[data-tess-clear]");
  if (clr) {
    const inp = groupInput(clr);
    if (!inp) return;
    inp.value = ""; fire(inp, "input"); fire(inp, "change"); inp.focus();
    return;
  }
  const rev = e.target.closest?.("[data-tess-reveal]");
  if (rev) {
    const inp = groupInput(rev);
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    rev.setAttribute("aria-pressed", String(show));
    const ic = rev.querySelector("tess-icon");
    if (ic) ic.setAttribute("name", show ? "eye-off" : "eye");
  }
});
const syncClear = (inp) => {
  const g = inp.closest?.(".tess-input-group");
  if (!g) return;
  for (const b of g.querySelectorAll("[data-tess-clear]")) b.hidden = !inp.value;
};
document.addEventListener("input", (e) => { if (e.target.classList?.contains("tess-input-group__input")) syncClear(e.target); });

function initForms(root = document) {
  for (const i of root.querySelectorAll(".tess-input-group__input")) syncClear(i);
  for (const i of root.querySelectorAll("input[data-tess-money]")) money(i);
  for (const b of root.querySelectorAll("[data-tess-reveal]")) if (!b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", "false");
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => initForms(), { once: true });
else queueMicrotask(() => initForms());
