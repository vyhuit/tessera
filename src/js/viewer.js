// ── Viewer (lightbox): look through images full screen, with an optional details panel ──
//   const v = Tessera.viewer({ items: [{ src, alt }], index: 0, side: (item, i, v) => html|Node, onChange, onClose });
//   v.go(i) · v.next() · v.prev() · v.setItems(items, index) · v.refresh() · v.close() · v.closed (Promise)
// Phone: full screen, image on top + panel below; swipe left/right = previous/next, swipe down on the image = close.
// Wide screen (≥ 900px): image | panel side by side; ← → keys and arrow buttons. Esc closes.
class Viewer {
  constructor({ items = [], index = 0, side = null, label = t("image"), onChange = null, onClose = null, className = "", mount = document.body } = {}) {
    this.items = items.map(viewerItem);
    this.index = clampIndex(index, this.items.length);
    this.sideFn = side;
    this.onChange = onChange;
    this.onClose = onClose;
    const d = document.createElement("dialog");
    d.className = ["tess-viewer", side && "tess-viewer--side", className].filter(Boolean).join(" ");
    d.setAttribute("aria-label", label);
    d.innerHTML = `<div class="tess-viewer__stage">
        <img class="tess-viewer__img" alt="" draggable="false">
        <span class="tess-viewer__count" aria-live="polite"></span>
        <button type="button" class="tess-viewer__btn tess-viewer__close" aria-label="${esc(t("close"))}">${icon("close")}</button>
        <button type="button" class="tess-viewer__btn tess-viewer__nav tess-viewer__nav--prev" aria-label="${esc(t("prev"))}">${icon("chevron-left")}</button>
        <button type="button" class="tess-viewer__btn tess-viewer__nav tess-viewer__nav--next" aria-label="${esc(t("next"))}">${icon("chevron-right")}</button>
      </div>${side ? '<div class="tess-viewer__side"></div>' : ""}`;
    this.el = d;
    this.stage = d.querySelector(".tess-viewer__stage");
    this.img = d.querySelector(".tess-viewer__img");
    this.count = d.querySelector(".tess-viewer__count");
    this.side = d.querySelector(".tess-viewer__side");
    d.querySelector(".tess-viewer__close").addEventListener("click", () => this.close());
    d.querySelector(".tess-viewer__nav--prev").addEventListener("click", () => this.prev());
    d.querySelector(".tess-viewer__nav--next").addEventListener("click", () => this.next());
    d.addEventListener("cancel", (e) => { e.preventDefault(); this.close(); });
    d.addEventListener("keydown", (e) => {
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); this.next(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); this.prev(); }
    });
    this.#swipe();
    mount.append(d);
    this.closed = new Promise((r) => { this._resolve = r; });
  }

  get item() { return this.items[this.index]; }

  open() {
    if (this.el.open) return this;
    scrollLock.on();
    this.el.showModal();
    this.render();
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add("is-open")));
    this.el.dispatchEvent(new CustomEvent("tess-open", { bubbles: true }));
    return this;
  }

  // Draw the current image + panel. Call v.refresh() after changing data the panel shows.
  render() {
    const it = this.item;
    if (!it) return this;
    if (this.img.getAttribute("src") !== it.src) this.img.src = it.src;
    this.img.alt = it.alt || "";
    const n = this.items.length;
    this.count.textContent = n > 1 ? `${this.index + 1} / ${n}` : "";
    this.el.classList.toggle("tess-viewer--single", n < 2);
    if (this.side) {
      const top = this.side.scrollTop;
      this.side.replaceChildren(toNode(this.sideFn(it, this.index, this)));
      this.side.scrollTop = top;
    }
    for (const k of [-1, 1]) { const nb = this.items[(this.index + k + n) % n]; if (nb && n > 1) new Image().src = nb.src; }
    return this;
  }
  refresh() { return this.render(); }

  go(i) {
    const n = this.items.length;
    if (!n) return this;
    const next = ((i % n) + n) % n;
    if (next === this.index) return this.render();
    this.index = next;
    if (this.side) this.side.scrollTop = 0;
    this.render();
    this.onChange?.(this.index, this.item, this);
    return this;
  }
  next() { return this.items.length > 1 ? this.go(this.index + 1) : this; }
  prev() { return this.items.length > 1 ? this.go(this.index - 1) : this; }

  // Replace the list (e.g. after deleting an image). An empty list closes the viewer.
  setItems(items, index = this.index) {
    this.items = items.map(viewerItem);
    if (!this.items.length) { this.close(); return this; }
    this.index = clampIndex(index, this.items.length);
    return this.render();
  }

  async close(result) {
    if (!this.el.open || this._closing) return;
    this._closing = true;
    this.el.classList.remove("is-open");
    await wait(220);
    this.el.close();
    scrollLock.off();
    this.el.remove();
    this.el.dispatchEvent(new CustomEvent("tess-close", { bubbles: true, detail: { result } }));
    this.onClose?.(result);
    this._resolve?.(result);
  }

  // Swipe on the image: sideways = previous/next, down = close
  #swipe() {
    let x0 = null, y0 = null;
    this.stage.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1 || e.target.closest("button")) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    this.stage.addEventListener("touchend", (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) dx < 0 ? this.next() : this.prev();
      else if (dy > 90 && dy > Math.abs(dx) * 1.5) this.close();
    }, { passive: true });
  }
}

const viewerItem = (x) => (typeof x === "string" ? { src: x } : x);
const clampIndex = (i, n) => Math.min(Math.max(0, i | 0), Math.max(0, n - 1));
const viewer = (opts) => new Viewer(opts).open();
