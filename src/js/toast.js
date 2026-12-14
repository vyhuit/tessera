// ── Toast: short self-dismissing message ──
//   Tessera.toast("Saved")  ·  Tessera.toast("Network error", { tone: "bad" })
//   Tessera.toast("Deleted", { action: { label: "Undo", onClick: undo } })
// Lives in the top layer (popover), so it shows even while a sheet/dialog is open.
let toaster = null;
const TOAST_ICON = { ok: "check-circle", bad: "x-circle", warn: "alert-circle", info: "info" };

function ensureToaster() {
  if (toaster?.isConnected) return toaster;
  toaster = document.createElement("div");
  toaster.className = "tess-toaster";
  toaster.setAttribute("role", "status");
  toaster.setAttribute("aria-live", "polite");
  if ("popover" in HTMLElement.prototype) toaster.popover = "manual";
  document.body.append(toaster);
  return toaster;
}
function raise(el) {
  if (!el.popover) return;
  try { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); } catch { /* older browsers: still shown as position: fixed */ }
}

function toast(message, { tone = "", icon: ic = "", duration = 2400, action = null } = {}) {
  const host = ensureToaster();
  const el = document.createElement("div");
  el.className = `tess-toast${tone ? ` tess-toast--${tone}` : ""}`;
  const name = ic || TOAST_ICON[tone];
  el.innerHTML = `${name ? `<tess-icon name="${esc(name)}"></tess-icon>` : ""}<span class="tess-toast__text"></span>`;
  el.querySelector(".tess-toast__text").textContent = message;
  if (action) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "tess-toast__action"; b.textContent = action.label;
    b.addEventListener("click", () => { action.onClick?.(); dismiss(); });
    el.append(b);
  }
  while (host.children.length >= 3) host.firstElementChild.remove();
  host.append(el);
  raise(host);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-in")));
  let timer = setTimeout(dismiss, action ? Math.max(duration, 5000) : duration);
  el.addEventListener("pointerenter", () => clearTimeout(timer));
  el.addEventListener("pointerleave", () => { timer = setTimeout(dismiss, 1200); });
  async function dismiss() {
    clearTimeout(timer);
    el.classList.remove("is-in");
    await wait(260);
    el.remove();
    if (!host.children.length && host.popover) { try { host.hidePopover(); } catch { /* ignore */ } }
  }
  return { dismiss };
}
