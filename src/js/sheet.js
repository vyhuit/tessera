// ── Sheet: slides up from the bottom (phone) / centred card (desktop) ──
// Imperative:  const s = Tessera.sheet({ title, content, actions, onClose });  s.setContent(html); s.close();
// Gestures: drag down to close (bottom sheet / centred card), drag right to close (side panel on wide screens).
// Variants: side (docks right on wide screens — edit next to the page), tall (fixed ~90% height on phones), footer (sticky bottom bar).
// Declarative: <tess-sheet id="x" heading="Title">…<button slot="actions">Save</button></tess-sheet>
//              <button data-tess-open="x">Open</button>   ·   document.getElementById("x").open()
const mqSheetMobile = matchMedia("(max-width: 719.98px)");

class Sheet {
  constructor({ title = "", content = "", actions = null, footer = null, side = false, tall = false, closeLabel = t("close"), dismissible = true, onClose = null, keep = false, mount = document.body, className = "" } = {}) {
    this.keep = keep;
    this.onClose = onClose;
    this.dismissible = dismissible;
    const d = document.createElement("dialog");
    const tid = nextId("tess-sheet-title");
    d.className = ["tess-sheet", side && "tess-sheet--side", tall && "tess-sheet--tall", className].filter(Boolean).join(" ");
    d.setAttribute("aria-labelledby", tid);
    d.innerHTML = `<div class="tess-sheet__panel">
      <div class="tess-sheet__grab" aria-hidden="true"></div>
      <div class="tess-sheet__bar"><span class="tess-sheet__start"></span><h2 class="tess-sheet__title" id="${tid}" tabindex="-1" autofocus></h2><span class="tess-sheet__end"></span></div>
      <div class="tess-sheet__body"></div><div class="tess-sheet__foot" hidden></div></div>`;
    this.el = d;
    this.panel = d.querySelector(".tess-sheet__panel");
    this.body = d.querySelector(".tess-sheet__body");
    this.foot = d.querySelector(".tess-sheet__foot");
    this.titleEl = d.querySelector(".tess-sheet__title");
    this.startEl = d.querySelector(".tess-sheet__start");
    this.endEl = d.querySelector(".tess-sheet__end");
    if (dismissible) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tess-btn tess-btn--ghost"; b.textContent = closeLabel;
      b.addEventListener("click", () => this.close());
      this.startEl.append(b);
    }
    this.setTitle(title);
    this.setContent(content);
    this.setActions(actions);
    this.setFooter(footer);
    d.addEventListener("cancel", (e) => { e.preventDefault(); if (this.dismissible) this.close(); });
    d.addEventListener("click", (e) => { if (e.target === d && this.dismissible) this.close(); });
    this.#drag();
    mount.append(d);
    this.closed = new Promise((r) => { this._resolve = r; });
  }

  setTitle(title) { this.titleEl.textContent = title || ""; return this; }
  setContent(content) { this.body.replaceChildren(toNode(content)); return this; }
  // footer: Node | HTML string | null (hidden). A sticky bar under the content, e.g. "Saved · Done".
  setFooter(footer) {
    this.foot.replaceChildren(toNode(footer));
    this.foot.hidden = footer == null || footer === false || footer === "";
    return this;
  }
  // actions: Node | HTML string | [{ label, onClick, primary, tone }]
  setActions(actions) {
    this.endEl.replaceChildren();
    if (Array.isArray(actions)) {
      for (const a of actions) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `tess-btn tess-btn--ghost${a.tone === "danger" ? " tess-btn--danger-soft" : ""}`;
        if (a.primary !== false) b.style.fontWeight = "700";
        b.textContent = a.label;
        b.addEventListener("click", () => a.onClick?.(this));
        this.endEl.append(b);
      }
    } else if (actions) this.endEl.append(toNode(actions));
    return this;
  }

  open() {
    if (this.el.open) return this;
    this._untrack = trackKeyboard(this.el);
    scrollLock.on();
    this.el.showModal();
    this.body.scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add("is-open")));
    this.el.dispatchEvent(new CustomEvent("tess-open", { bubbles: true }));
    return this;
  }

  async close(result) {
    if (!this.el.open || this._closing) return;
    this._closing = true;
    this.el.classList.remove("is-open", "is-dragging");
    await wait(360);
    this.el.close();
    this.el.style.removeProperty("--tess-drag");
    this._untrack?.();
    scrollLock.off();
    this._closing = false;
    this.el.dispatchEvent(new CustomEvent("tess-close", { bubbles: true, detail: { result } }));
    this.onClose?.(result);
    this._resolve?.(result);
    this.closed = new Promise((r) => { this._resolve = r; });
    if (!this.keep) this.el.remove();
  }

  // Drag to close. Bottom sheet (phone) and centred card: down. Side panel (≥ 720px): right.
  // Starts anywhere on the panel unless that touch should scroll something or edit a field (see canDragFrom).
  #drag() {
    const d = this.el, panel = this.panel;
    dragGesture(panel, (e) => {
      if (!this.dismissible || this._closing) return null;
      const side = d.classList.contains("tess-sheet--side") && !mqSheetMobile.matches;
      const axis = side ? "x" : "y";
      if (!canDragFrom(e.target, panel, axis, 1)) return null;
      return { [axis]: {
        dir: 1,
        onDrag: (dist) => { d.classList.add("is-dragging"); d.style.setProperty("--tess-drag", `${dist}px`); },
        onEnd: (dist, v) => {
          d.classList.remove("is-dragging");
          if (flung(dist, v)) this.close();
          else d.style.removeProperty("--tess-drag");
        },
      } };
    });
  }
}

const sheet = (opts) => new Sheet(opts).open();

class TessSheet extends HTMLElement {
  static observedAttributes = ["open", "heading"];
  connectedCallback() {
    if (this.sheet) return;
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", () => this.connectedCallback(), { once: true }); return; }
    const actions = this.querySelector(':scope > [slot="actions"]');
    const footer = this.querySelector(':scope > [slot="footer"]');
    actions?.removeAttribute("slot");
    footer?.removeAttribute("slot");
    const content = document.createDocumentFragment();
    for (const n of [...this.childNodes]) if (n !== actions && n !== footer) content.append(n);
    this.sheet = new Sheet({
      title: this.getAttribute("heading") || "", content, actions, footer,
      side: this.hasAttribute("side"), tall: this.hasAttribute("tall"),
      dismissible: !this.hasAttribute("persistent"), keep: true, mount: this,
      onClose: () => { if (this.hasAttribute("open")) this.removeAttribute("open"); },
    });
    if (this.hasAttribute("open")) this.sheet.open();
  }
  attributeChangedCallback(name, _, v) {
    if (!this.sheet) return;
    if (name === "heading") this.sheet.setTitle(v);
    if (name === "open") v == null ? this.sheet.close() : this.sheet.open();
  }
  open() { this.setAttribute("open", ""); }
  close() { this.removeAttribute("open"); }
  get body() { return this.sheet?.body; }
}

document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-tess-open]");
  if (!b) return;
  const el = document.getElementById(b.dataset.tessOpen);
  if (el?.open) el.open();
});
