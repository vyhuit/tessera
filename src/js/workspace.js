// ── <tess-workspace>: work surface + one inspector panel (markup and layout in app.css) ──
// Attributes: side="left" (panel on the left ≥ 900px) · collapsed (phone: only the tab row shows).
// Phones (< 900px): tapping the tab that is already open collapses the panel; tapping any tab opens it again.
// Fires "tess-resize" (detail { width, height }) whenever .tess-workspace__main changes size — canvases re-measure
// there instead of listening to window resize (the panel opening/collapsing changes the main area too).
// .collapsed (read/write) · .tab (id of the open panel, read/write) · .narrow (true below 900px)
class TessWorkspace extends HTMLElement {
  static WIDE = "(min-width: 900px)";
  connectedCallback() {
    if (this._ready) return;
    this._ready = true;
    this.addEventListener("tess-tab", (e) => {
      if (!e.target.closest(".tess-workspace__panel") || e.target.closest("tess-workspace") !== this) return;
      if (this.narrow) this.collapsed = e.detail.reselect ? !this.collapsed : false;
    });
    const main = this.querySelector(":scope > .tess-workspace__main");
    if (main && "ResizeObserver" in window) {
      let last = "";
      this._ro = new ResizeObserver(([en]) => {
        const { width, height } = en.contentRect;
        const k = `${Math.round(width)}x${Math.round(height)}`;
        if (k === last) return;
        last = k;
        this.dispatchEvent(new CustomEvent("tess-resize", { bubbles: true, detail: { width, height } }));
      });
      this._ro.observe(main);
    }
    onReady(() => initAllTabs(this));
  }
  disconnectedCallback() { this._ro?.disconnect(); this._ready = false; }
  get narrow() { return !matchMedia(TessWorkspace.WIDE).matches; }
  get collapsed() { return this.hasAttribute("collapsed"); }
  set collapsed(v) {
    if (v === this.collapsed) return;
    this.toggleAttribute("collapsed", !!v);
    for (const t of this.querySelectorAll('.tess-workspace__panel [role="tab"][aria-selected="true"]')) t.setAttribute("aria-expanded", String(!v));
    this.dispatchEvent(new CustomEvent("tess-collapse", { bubbles: true, detail: { collapsed: !!v } }));
  }
  get tab() { return this.querySelector('.tess-workspace__panel [role="tab"][aria-selected="true"]')?.getAttribute("aria-controls") || ""; }
  set tab(id) {
    const t = this.querySelector(`.tess-workspace__panel [role="tab"][aria-controls="${CSS.escape(id)}"]`);
    if (t) { initTablist(t.closest('[role="tablist"]')); selectTab(t); this.collapsed = false; }
  }
}
