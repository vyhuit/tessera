// ── Menu: dropdown / overflow / context menu ──
// const v = await Tessera.menu(anchor, items, { at, align, title })  → the chosen item's value, or null.
// items: [{ label, value, icon, hint, checked, danger, disabled, onSelect }, "-" (separator), { heading: "Group" }]
// Wide screens: a popover next to the anchor (or at `at: {x, y}`), kept inside the viewport, in the top layer (Popover
// API) so it also works inside an open sheet/dialog. Phones (< 720px): the same list in a bottom sheet.
// Keyboard: ↑ ↓ Home End, typeahead, Enter/Space, Esc (focus returns to the anchor), Tab closes.
// Calling menu() again on the same anchor while it is open (or right after a click outside closed it) just closes it.
// Close from code: the returned Promise has .close() (resolves null), or pass { signal } (an AbortSignal; aborting
// resolves null). Focus goes back to the anchor only if it was inside the menu, so closing never steals focus.
// Tessera.contextMenu(el, items | (event) => items, opts) → right-click on desktop, long-press on touch. Returns detach();
// detach.close() closes a menu it opened; opts.signal aborting does both (detach + close).
let openMenu = null;

function menuItems(items, onPick) {
  const list = document.createElement("div");
  const hasCheck = items.some((it) => it && typeof it === "object" && "checked" in it);
  for (const it of items) {
    if (it === "-" || it?.separator) { const s = document.createElement("div"); s.className = "tess-menu__sep"; s.setAttribute("role", "separator"); list.append(s); continue; }
    if (it?.heading) { const h = document.createElement("div"); h.className = "tess-menu__heading"; h.setAttribute("role", "presentation"); h.textContent = it.heading; list.append(h); continue; }
    if (!it) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.className = `tess-menu__item${it.danger ? " tess-menu__item--danger" : ""}`;
    b.tabIndex = -1;
    if ("checked" in it) { b.setAttribute("role", "menuitemcheckbox"); b.setAttribute("aria-checked", String(!!it.checked)); }
    else b.setAttribute("role", "menuitem");
    if (it.disabled) b.setAttribute("aria-disabled", "true");
    b.innerHTML = `${hasCheck ? `<span class="tess-menu__check">${icon("check")}</span>` : ""}${it.icon ? `<span class="tess-menu__icon">${icon(it.icon)}</span>` : ""}<span class="tess-menu__label"></span>${it.hint ? `<span class="tess-menu__hint"></span>` : ""}`;
    b.querySelector(".tess-menu__label").textContent = it.label ?? "";
    if (it.hint) b.querySelector(".tess-menu__hint").textContent = it.hint;
    b.addEventListener("click", () => { if (!it.disabled) onPick(it); });
    list.append(b);
  }
  return list;
}

function menuKeys(root, close) {
  let typed = "", typedAt = 0;
  const items = () => [...root.querySelectorAll(".tess-menu__item:not([aria-disabled='true'])")];
  root.addEventListener("keydown", (e) => {
    const all = items();
    const i = all.indexOf(document.activeElement);
    const go = (n) => { const el = all[(n + all.length) % all.length]; el?.focus(); e.preventDefault(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i < 0 ? all.length - 1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null, true); }
    else if (e.key === "Tab") close(null, false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ") {
      const now = e.timeStamp;
      typed = (now - typedAt > 700 ? "" : typed) + e.key.toLowerCase(); typedAt = now;
      const start = i + (typed.length === 1 ? 1 : 0);
      const order = [...all.slice(start), ...all.slice(0, start)];
      const hit = order.find((el) => el.textContent.trim().toLowerCase().startsWith(typed));
      if (hit) { hit.focus(); e.preventDefault(); }
    }
  });
}

// Place `el` next to a rect (or a point) inside the viewport: below, flipped above when there is more room there.
function placeMenu(el, { rect, at, align = "start" }) {
  const m = 8, vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const r = at ? { left: at.x, right: at.x, top: at.y, bottom: at.y, width: 0 } : rect;
  const below = vh - r.bottom - m, above = r.top - m;
  const up = el.offsetHeight > below && above > below;
  el.style.setProperty("--tess-menu-max", `${Math.max(120, (up ? above : below) - 4)}px`);
  const h = el.offsetHeight, w = el.offsetWidth;
  let x = align === "end" && !at ? r.right - w : r.left;
  x = Math.min(Math.max(m, x), vw - w - m);
  const y = up ? Math.max(m, r.top - h - 4) : Math.min(r.bottom + 4, vh - h - m);
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
  el.style.setProperty("--tess-menu-origin", `${up ? "bottom" : "top"} ${align === "end" && !at ? "right" : "left"}`);
}

// A menu Promise that can also be closed from code
const closable = (promise, close) => Object.assign(promise, { close });
const settled = () => closable(Promise.resolve(null), () => {});

function menu(anchor, items, { at = null, align = "start", title = "", label = "", signal = null } = {}) {
  if (signal?.aborted) return settled();
  // Toggle: same anchor again closes; a click that just light-dismissed this anchor's menu does not reopen it
  if (openMenu?.anchor === anchor && anchor) { openMenu.close(null, false); return settled(); }
  if (anchor && anchor._tessMenuClosed && performance.now() - anchor._tessMenuClosed < 350) return settled();
  openMenu?.close(null, false);
  let closeFromCode = () => {};
  const p = new Promise((resolve) => {
    let done = false, sheet = null, pop = null, offOutside = null;
    const restoreFocus = (refocus) => { if (refocus && anchor?.isConnected) anchor.focus({ preventScroll: true }); };
    const onAbort = () => closeFromCode();
    const close = (value, refocus = true, it = null) => {
      if (done) return;
      done = true;
      signal?.removeEventListener("abort", onAbort);
      if (openMenu?.close === close) openMenu = null;
      anchor?.setAttribute?.("aria-expanded", "false");
      offOutside?.();
      window.removeEventListener("resize", onResize);
      if (sheet) sheet.close();
      if (pop) {
        pop.classList.remove("is-open");
        if (pop.matches?.(":popover-open")) { try { pop.hidePopover(); } catch { /* already hidden */ } }
        setTimeout(() => pop.remove(), reduceMotion() ? 0 : 160);
      }
      restoreFocus(refocus);
      if (it) it.onSelect?.(it);
      resolve(value);
    };
    // From code: refocus the anchor only when focus is in the menu (else it would be lost with the menu's DOM)
    closeFromCode = () => {
      const a = document.activeElement;
      close(null, !!a && (list.contains(a) || !!sheet?.el.contains(a)));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    const pick = (it) => close(it.value ?? it.label ?? null, true, it);
    const list = menuItems(items, pick);
    list.classList.add("tess-menu");
    list.setAttribute("role", "menu");
    if (label || title) list.setAttribute("aria-label", label || title);
    menuKeys(list, close);
    const onResize = () => close(null, false);
    if (anchor) { anchor.setAttribute("aria-haspopup", "menu"); anchor.setAttribute("aria-expanded", "true"); }
    openMenu = { anchor, close };

    if (mqSheetMobile.matches) {
      list.classList.add("tess-menu--sheet");
      sheet = new Sheet({ title, content: list, onClose: () => close(null, true) });
      sheet.open();
      return;
    }
    pop = list;
    const usePopover = typeof pop.showPopover === "function";
    if (usePopover) {
      pop.popover = "auto";
      pop.addEventListener("toggle", (e) => {
        if (e.newState !== "closed" || done) return;
        if (anchor) anchor._tessMenuClosed = performance.now();   // light dismiss (click outside / Esc)
        close(null, false);
      });
    } else {
      const outside = (e) => {
        if (pop.contains(e.target)) return;
        if (anchor && anchor.contains(e.target)) anchor._tessMenuClosed = performance.now();
        close(null, false);
      };
      document.addEventListener("pointerdown", outside, true);
      offOutside = () => document.removeEventListener("pointerdown", outside, true);
    }
    // Inside an open modal dialog/sheet, mount there so the popover stays clickable in older browsers too
    (anchor?.closest?.("dialog[open]") || document.body).append(pop);
    if (usePopover) pop.showPopover();
    placeMenu(pop, { rect: anchor?.getBoundingClientRect(), at, align });
    window.addEventListener("resize", onResize);
    requestAnimationFrame(() => pop.classList.add("is-open"));
    // Focus: first enabled item, so arrow keys work at once (screen readers announce the menu)
    pop.querySelector(".tess-menu__item:not([aria-disabled='true'])")?.focus({ preventScroll: true });
  });
  return closable(p, () => closeFromCode());
}

// Right-click (mouse) or long-press (touch, 500ms without moving) opens a menu at the pointer.
function contextMenu(el, items, opts = {}) {
  const { signal = null, ...menuOpts } = opts;
  if (signal?.aborted) return Object.assign(() => {}, { close: () => {} });
  let current = null;
  const get = (e) => (typeof items === "function" ? items(e) : items);
  const open = (e, x, y) => {
    const list = get(e);
    if (!list?.length) return;
    const m = current = menu(null, list, { ...menuOpts, at: { x, y } });
    m.then((v) => { if (current === m) current = null; opts.onSelect?.(v, e); });
  };
  // Android also fires contextmenu on a long-press: whichever comes first opens the menu, once
  const onCtx = (e) => { e.preventDefault(); const already = lp.fired; cancel(); if (!already) open(e, e.clientX, e.clientY); lp.fired = false; };
  const lp = { timer: 0, x: 0, y: 0, fired: false };
  const cancel = () => { clearTimeout(lp.timer); lp.timer = 0; };
  const onStart = (e) => {
    if (e.touches.length !== 1) return cancel();
    const p = e.touches[0];
    lp.x = p.clientX; lp.y = p.clientY; lp.fired = false;
    lp.timer = setTimeout(() => { lp.fired = true; navigator.vibrate?.(10); open(e, lp.x, lp.y); }, 500);
  };
  const onMove = (e) => { const p = e.touches[0]; if (p && Math.hypot(p.clientX - lp.x, p.clientY - lp.y) > 10) cancel(); };
  const onEnd = (e) => { cancel(); if (lp.fired && e.cancelable) e.preventDefault(); };   // no click after a long-press
  el.addEventListener("contextmenu", onCtx);
  el.addEventListener("touchstart", onStart, { passive: true });
  el.addEventListener("touchmove", onMove, { passive: true });
  el.addEventListener("touchend", onEnd);
  el.addEventListener("touchcancel", cancel);
  const detach = () => {
    cancel();
    el.removeEventListener("contextmenu", onCtx);
    el.removeEventListener("touchstart", onStart);
    el.removeEventListener("touchmove", onMove);
    el.removeEventListener("touchend", onEnd);
    el.removeEventListener("touchcancel", cancel);
    signal?.removeEventListener("abort", onAbort);
  };
  const close = () => current?.close();
  const onAbort = () => { detach(); close(); };
  signal?.addEventListener("abort", onAbort, { once: true });
  return Object.assign(detach, { close });
}
