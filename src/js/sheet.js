// ── Sheet: slides up from the bottom (phone) / centred card (desktop) ──
// Imperative:  const s = Tessera.sheet({ title, content, actions, onClose });  s.setContent(html); s.close();
// Gestures: drag down to close (bottom sheet / centred card), drag right to close (side panel on wide screens).
// Variants: side (docks right on wide screens — edit next to the page), tall (fixed ~90% height on phones), footer (sticky bottom bar).
// Async actions (opt-in, `busy: true` on the sheet or on one action): Tessera runs onClick(sheet) and waits for it.
//   While it runs: every action and the close control are disabled, the clicked one shows a spinner; Esc, backdrop
//   and drag do nothing. Resolved → the sheet closes (closed resolves with the value), unless it resolved to `false`
//   or `{ keepOpen: true }`. Rejected/thrown → the sheet stays open and shows the error's message above the content.
//   Without `busy` the return value is ignored, as before 1.8. sheet.close() from code always works.
//   sheet.setError(message | null) shows/clears that error line yourself (e.g. a validation message).
// Declarative: <tess-sheet id="x" heading="Title">…<button slot="actions">Save</button></tess-sheet>
//              <button data-tess-open="x">Open</button>   ·   document.getElementById("x").open()
const mqSheetMobile = matchMedia("(max-width: 719.98px)");

class Sheet {
  constructor({ title = "", content = "", actions = null, footer = null, side = false, tall = false, closeLabel = t("close"), dismissible = true, onClose = null, keep = false, mount = document.body, className = "", busy = false } = {}) {
    this.keep = keep;
    this.busyActions = busy;
    this.busy = false;
    this.onClose = onClose;
    this.dismissible = dismissible;
    const d = document.createElement("dialog");
    const tid = nextId("tess-sheet-title");
    d.className = ["tess-sheet", side && "tess-sheet--side", tall && "tess-sheet--tall", className].filter(Boolean).join(" ");
    d.setAttribute("aria-labelledby", tid);
    d.innerHTML = `<div class="tess-sheet__panel">
      <div class="tess-sheet__grab" aria-hidden="true"></div>
      <div class="tess-sheet__bar"><span class="tess-sheet__start"></span><h2 class="tess-sheet__title" id="${tid}" tabindex="-1" autofocus></h2><span class="tess-sheet__end"></span></div>
      <div class="tess-sheet__error tess-banner tess-tone-bad" role="alert" hidden><tess-icon name="alert-circle"></tess-icon><div class="tess-banner__main"></div></div>
      <div class="tess-sheet__body"></div><div class="tess-sheet__foot" hidden></div></div>`;
    this.el = d;
    this.panel = d.querySelector(".tess-sheet__panel");
    this.body = d.querySelector(".tess-sheet__body");
    this.foot = d.querySelector(".tess-sheet__foot");
    this.titleEl = d.querySelector(".tess-sheet__title");
    this.startEl = d.querySelector(".tess-sheet__start");
    this.endEl = d.querySelector(".tess-sheet__end");
    this.errorEl = d.querySelector(".tess-sheet__error");
    if (dismissible) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tess-btn tess-btn--ghost"; b.textContent = closeLabel;
      b.addEventListener("click", () => this.#dismiss());
      this.startEl.append(b);
      this.closeBtn = b;
    }
    this.setTitle(title);
    this.setContent(content);
    this.setActions(actions);
    this.setFooter(footer);
    d.addEventListener("cancel", (e) => { e.preventDefault(); this.#dismiss(); });
    d.addEventListener("click", (e) => { if (e.target === d) this.#dismiss(); });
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
  // An error line above the content (role="alert"); null/"" hides it
  setError(message) {
    const m = message == null || message === false ? "" : String(message);
    this.errorEl.querySelector(".tess-banner__main").textContent = m;
    this.errorEl.hidden = !m;
    return this;
  }
  // actions: Node | HTML string | [{ label, onClick, primary, tone, busy }]
  setActions(actions) {
    this.endEl.replaceChildren();
    if (Array.isArray(actions)) {
      for (const a of actions) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `tess-btn tess-btn--ghost${a.tone === "danger" ? " tess-btn--danger-soft" : ""}`;
        if (a.primary !== false) b.style.fontWeight = "700";
        b.textContent = a.label;
        b.addEventListener("click", () => {
          if (this.busy) return;
          if (a.busy ?? this.busyActions) this.#run(a, b);
          else a.onClick?.(this);
        });
        this.endEl.append(b);
      }
    } else if (actions) this.endEl.append(toNode(actions));
    return this;
  }

  // busy action: lock the sheet, wait for onClick, then close / keep open / show the error
  async #run(a, b) {
    this.busy = true;
    this.setError(null);
    const others = [...this.endEl.querySelectorAll("button"), this.closeBtn].filter((x) => x && x !== b && !x.disabled);
    others.forEach((x) => { x.disabled = true; });
    b.classList.add("is-busy");
    b.setAttribute("aria-busy", "true");
    this.el.setAttribute("aria-busy", "true");
    let result, failed = false;
    try { result = await a.onClick?.(this); }
    catch (e) { failed = true; result = e; }
    this.busy = false;
    others.forEach((x) => { x.disabled = false; });
    b.classList.remove("is-busy");
    b.removeAttribute("aria-busy");
    this.el.removeAttribute("aria-busy");
    const open = this.el.open && !this._closing;
    if (failed) {
      const msg = (result && result.message) || (typeof result === "string" && result) || t("error");
      if (open) { this.setError(msg); this.errorEl.scrollIntoView?.({ block: "nearest" }); }
      else toast(msg, { tone: "bad" });   // closed from code meanwhile: still tell the user
      return;
    }
    if (result === false || result?.keepOpen) return;
    if (open) this.close(result);
  }

  #dismiss() { if (this.dismissible && !this.busy) this.close(); }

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
      if (!this.dismissible || this._closing || this.busy) return null;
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
