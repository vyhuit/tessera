// ── Small controls: segmented, copy, colour mode ──

// <tess-segmented value="24h" [name="range"]><button type="button" value="24h" aria-pressed="true">24 hours</button>…</tess-segmented>
// Fires a bubbling "change" event with detail.value · .value is read/write · ← → keys switch.
// Server rendering (1.9): the element sets no attribute on itself (role "group" goes through ElementInternals) and
// touches its buttons only where they differ from the value: render `type="button"` and the right `aria-pressed` on
// each button and hydration finds exactly the server HTML. Older markup (no type / aria-pressed) is still fixed up.
// Forms: a form-associated element — with `name`, the value is submitted like an input's (FormData, form submit).
class TessSegmented extends HTMLElement {
  static formAssociated = true;
  static observedAttributes = ["value"];
  #internals = null;
  #value = "";
  #initial = null;
  connectedCallback() {
    if (this._ready) return;
    this._ready = true;
    try { this.#internals = this.attachInternals(); } catch { this.#internals = null; }
    if (ARIA_INTERNALS && this.#internals) this.#internals.role = "group";
    else if (!this.hasAttribute("role")) this.setAttribute("role", "group");
    this.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.parentElement !== this || b.disabled) return;
      this.#pick(b);
    });
    this.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const bs = this.#buttons().filter((b) => !b.disabled);
      const i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      const n = bs[(i + (e.key === "ArrowRight" ? 1 : -1) + bs.length) % bs.length];
      n.focus(); this.#pick(n);
      e.preventDefault();
    });
    whenParsed(this, () => { this.#sync(); this.#initial = this.value; });
  }
  attributeChangedCallback() { if (this._ready) this.#sync(); }
  formResetCallback() { if (this.#initial != null) this.value = this.#initial; }
  #buttons() { return [...this.children].filter((c) => c.tagName === "BUTTON"); }
  #val(b) { return b.value || b.dataset.value || b.textContent.trim(); }
  #pick(b) {
    const v = this.#val(b);
    if (v === this.value) return;
    this.setAttribute("value", v);
    this.#sync();
    this.dispatchEvent(new CustomEvent("change", { bubbles: true, detail: { value: v } }));
  }
  #sync() {
    const bs = this.#buttons();
    let v = this.getAttribute("value");
    // No value attribute: the pressed button (or the first) is the value, kept inside the element (no attribute write)
    if (v == null) { const on = bs.find((b) => b.getAttribute("aria-pressed") === "true") || bs[0]; v = on ? this.#val(on) : ""; }
    this.#value = v;
    for (const b of bs) { if (!b.hasAttribute("type")) b.type = "button"; setAttr(b, "aria-pressed", String(this.#val(b) === v)); }
    try { this.#internals?.setFormValue?.(v); } catch { /* not form-associated in this browser */ }
  }
  get value() { return this.getAttribute("value") ?? this.#value; }
  set value(v) { this.setAttribute("value", v); this.#sync(); }
  get name() { return this.getAttribute("name") ?? ""; }
  get form() { return this.#internals?.form ?? null; }
}

// Copy: <button data-tess-copy="ssh root@…">…</button>  (data-tess-copy-label="SSH" → toast "Copied: SSH")
async function copy(text, label = "") {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    toast(`${t("copied")}${label || text ? `: ${label || text}` : ""}`, { tone: "ok" });
    return true;
  } catch {
    toast(t("copyFail"), { tone: "bad" });
    return false;
  }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest?.("[data-tess-copy]");
  if (el) copy(el.dataset.tessCopy, el.dataset.tessCopyLabel || "");
});

// Colour mode: Tessera.theme.set("dark" | "light" | "auto") — saved to localStorage when persist is on
const theme = {
  key: "tess-theme",
  get() { return document.documentElement.dataset.theme || "auto"; },
  set(mode, { persist = true } = {}) {
    const root = document.documentElement;
    if (mode === "light" || mode === "dark") root.dataset.theme = mode; else delete root.dataset.theme;
    if (persist) { try { mode === "auto" ? localStorage.removeItem(this.key) : localStorage.setItem(this.key, mode); } catch { /* ignore */ } }
    root.dispatchEvent(new CustomEvent("tess-theme", { bubbles: true, detail: { mode } }));
  },
  restore() { try { const m = localStorage.getItem(this.key); if (m) this.set(m, { persist: false }); } catch { /* ignore */ } },
  isDark() { const m = this.get(); return m === "dark" || (m === "auto" && matchMedia("(prefers-color-scheme: dark)").matches); },
};

// Style preset: Tessera.style.set("classic" | "bold" | "soft" | "minimal" | "modern") → <html data-tess-style>.
// "modern" is the base look (no attribute). Scope a preset to part of a page with data-tess-style on any element.
const styleApi = {
  key: "tess-style",
  list: STYLES,
  get() { return document.documentElement.dataset.tessStyle || "modern"; },
  set(name, { persist = false } = {}) {
    const root = document.documentElement;
    if (name && name !== "modern" && STYLES.includes(name)) root.dataset.tessStyle = name; else delete root.dataset.tessStyle;
    if (persist) { try { name === "modern" ? localStorage.removeItem(this.key) : localStorage.setItem(this.key, name); } catch { /* ignore */ } }
    root.dispatchEvent(new CustomEvent("tess-style", { bubbles: true, detail: { style: this.get() } }));
  },
  restore() { try { const s = localStorage.getItem(this.key); if (s) this.set(s); } catch { /* ignore */ } },
};
