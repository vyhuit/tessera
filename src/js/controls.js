// ── Small controls: segmented, copy, colour mode ──

// <tess-segmented value="24h"><button value="24h">24 hours</button><button value="7d">7 days</button></tess-segmented>
// Fires a bubbling "change" event with detail.value · .value is read/write · ← → keys switch.
class TessSegmented extends HTMLElement {
  connectedCallback() {
    if (this._ready) return;
    this._ready = true;
    if (!this.hasAttribute("role")) this.setAttribute("role", "group");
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
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => this.#sync(), { once: true });
    else this.#sync();
  }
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
    if (v == null) { const on = bs.find((b) => b.getAttribute("aria-pressed") === "true") || bs[0]; v = on ? this.#val(on) : ""; if (on) this.setAttribute("value", v); }
    for (const b of bs) { b.type = "button"; b.setAttribute("aria-pressed", String(this.#val(b) === v)); }
  }
  get value() { return this.getAttribute("value") ?? ""; }
  set value(v) { this.setAttribute("value", v); this.#sync(); }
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
