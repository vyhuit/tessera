// ── Viewer (lightbox): look through images full screen, with an optional details panel ──
//   const v = Tessera.viewer({ items: [{ src, alt }], index: 0, side: (item, i, v) => html|Node, onChange, onClose });
//   v.go(i) · v.next() · v.prev() · v.setItems(items, index) · v.refresh() · v.close() · v.closed (Promise)
//   v.zoomTo(scale, {x, y}?) · v.zoom
// Phone: full screen, image on top + panel below; swipe left/right = previous/next, swipe down on the image = close.
// Zoom (1×–4×): pinch, double-tap / double-click, + − 0 keys; while zoomed, drag pans the image.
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
      if (e.key === "+" || e.key === "=") { e.preventDefault(); this.zoomTo(this.zoom * 1.5); }
      if (e.key === "-") { e.preventDefault(); this.zoomTo(this.zoom / 1.5); }
      if (e.key === "0") { e.preventDefault(); this.zoomTo(1); }
    });
    this.#gestures();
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
    if (this.img.getAttribute("src") !== it.src) { this.img.src = it.src; this.#resetZoom(); }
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

  // ── Zoom: pinch, double-tap / double-click, + − 0 keys; drag (finger or mouse) to pan while zoomed ──
  get zoom() { return this._z?.s || 1; }
  zoomTo(scale = 1, at = null) {
    const z = this._z, r = this.stage.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const px = at ? at.x : cx, py = at ? at.y : cy;
    const s = Math.min(Math.max(1, scale), ZOOM_MAX);
    // keep the image point under (px, py) where it is
    const qx = (px - cx - z.x) / z.s, qy = (py - cy - z.y) / z.s;
    Object.assign(z, { s, x: px - cx - qx * s, y: py - cy - qy * s });
    this.#settle();
    return this;
  }
  #zoomed() { return this._z.s > 1.01; }
  #apply(dx = 0, dy = 0, extra = 1) {
    const z = this._z;
    this.img.style.transform = z.s === 1 && !dx && !dy && extra === 1 ? "" : `translate(${z.x + dx}px, ${z.y + dy}px) scale(${z.s * extra})`;
    this.el.classList.toggle("is-zoomed", this.#zoomed());
  }
  // keep the picture covering the stage while zoomed; snap back to 1× when almost there
  #settle() {
    const z = this._z;
    if (z.s < 1.05) Object.assign(z, { s: 1, x: 0, y: 0 });
    const r = this.stage.getBoundingClientRect();
    const nw = this.img.naturalWidth || r.width, nh = this.img.naturalHeight || r.height;
    const fit = Math.min(r.width / nw, r.height / nh);
    const mx = Math.max(0, (nw * fit * z.s - r.width) / 2), my = Math.max(0, (nh * fit * z.s - r.height) / 2);
    z.x = Math.min(mx, Math.max(-mx, z.x)); z.y = Math.min(my, Math.max(-my, z.y));
    this.el.classList.remove("is-gesture");
    this.#apply();
  }
  #resetZoom() { this._z = { s: 1, x: 0, y: 0 }; this.el.classList.remove("is-gesture"); this.#apply(); }

  #gestures() {
    const stage = this.stage, el = this.el;
    this._z = { s: 1, x: 0, y: 0 };
    // One finger at 1×: sideways = previous/next, down = close. The image follows the finger.
    dragGesture(stage, (e) => {
      if (this.#zoomed() || e.target.closest("button")) return null;
      const follow = (dx, dy, extra = 1) => { el.classList.add("is-gesture"); this.#apply(dx, dy, extra); };
      const done = () => { el.classList.remove("is-gesture"); el.style.removeProperty("--tess-fade"); this.#apply(); };
      return {
        x: this.items.length > 1 ? {
          dir: 0,
          onDrag: (d) => follow(d, 0),
          onEnd: (d, v) => { done(); if (flung(d, v, 60)) d < 0 ? this.next() : this.prev(); },
        } : null,
        y: {
          dir: 1,
          onDrag: (d) => { follow(0, d, 1 - Math.min(d, 400) / 1600); el.style.setProperty("--tess-fade", String(1 - Math.min(d, 300) / 450)); },
          onEnd: (d, v) => { if (flung(d, v, 90)) this.close(); else done(); },
        },
      };
    });

    // Pinch (two fingers) and pan (one finger while zoomed)
    let g = null;
    const pts = (e) => [...e.touches].map((t) => ({ x: t.clientX, y: t.clientY }));
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const begin = (e) => {
      const p = pts(e), z = this._z;
      if (p.length === 2) g = { pinch: true, d0: dist(p[0], p[1]), m0: mid(p[0], p[1]), s0: z.s, x0: z.x, y0: z.y };
      else if (p.length === 1 && this.#zoomed()) g = { pinch: false, p0: p[0], x0: z.x, y0: z.y };
      else g = null;
    };
    stage.addEventListener("touchstart", (e) => { if (!e.target.closest("button")) begin(e); }, { passive: true });
    stage.addEventListener("touchmove", (e) => {
      if (!g) return;
      const p = pts(e), z = this._z;
      if (g.pinch && p.length === 2) {
        const r = stage.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const s = Math.min(ZOOM_MAX * 1.2, Math.max(0.6, g.s0 * dist(p[0], p[1]) / g.d0));
        const m = mid(p[0], p[1]);
        const qx = (g.m0.x - cx - g.x0) / g.s0, qy = (g.m0.y - cy - g.y0) / g.s0;
        Object.assign(z, { s, x: m.x - cx - qx * s, y: m.y - cy - qy * s });
      } else if (!g.pinch && p.length === 1) {
        Object.assign(z, { x: g.x0 + p[0].x - g.p0.x, y: g.y0 + p[0].y - g.p0.y });
      } else return;
      el.classList.add("is-gesture");
      this.#apply();
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      if (!g) return;
      if (e.touches?.length) { begin(e); return; }   // one finger lifted from a pinch → keep panning
      g = null;
      this._z.s = Math.min(this._z.s, ZOOM_MAX);
      this.#settle();
    };
    stage.addEventListener("touchend", end);
    stage.addEventListener("touchcancel", end);

    // Double-tap (touch) / double-click (mouse): 1× ↔ 2.5× at that point
    let last = null;
    stage.addEventListener("touchend", (e) => {
      if (e.touches.length || e.changedTouches.length !== 1 || e.target.closest("button")) { last = null; return; }
      const t = e.changedTouches[0], now = e.timeStamp;
      if (last && now - last.t < 300 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 30) {
        last = null;
        if (e.cancelable) e.preventDefault();
        this.#toggleZoom({ x: t.clientX, y: t.clientY });
      } else last = { t: now, x: t.clientX, y: t.clientY };
    });
    stage.addEventListener("touchmove", () => { last = null; }, { passive: true });
    stage.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) this.#toggleZoom({ x: e.clientX, y: e.clientY }); });

    // Mouse: drag to pan while zoomed
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !this.#zoomed() || e.target.closest("button")) return;
      const z = this._z, x0 = z.x, y0 = z.y, sx = e.clientX, sy = e.clientY;
      stage.setPointerCapture(e.pointerId);
      el.classList.add("is-gesture");
      const move = (m) => { z.x = x0 + m.clientX - sx; z.y = y0 + m.clientY - sy; this.#apply(); };
      const up = () => { stage.removeEventListener("pointermove", move); stage.removeEventListener("pointerup", up); stage.removeEventListener("pointercancel", up); this.#settle(); };
      stage.addEventListener("pointermove", move);
      stage.addEventListener("pointerup", up);
      stage.addEventListener("pointercancel", up);
    });
  }
  #toggleZoom(at) { return this.#zoomed() ? this.zoomTo(1) : this.zoomTo(2.5, at); }
}

const ZOOM_MAX = 4;
const viewerItem = (x) => (typeof x === "string" ? { src: x } : x);
const clampIndex = (i, n) => Math.min(Math.max(0, i | 0), Math.max(0, n - 1));
const viewer = (opts) => new Viewer(opts).open();
