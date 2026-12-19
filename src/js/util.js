// ── Shared helpers + UI strings ──
// Language follows <html lang>: "vi…" → Vietnamese, anything else → English (the default).
// Override a string: Tessera.strings.en.close = "…".
const STRINGS = {
  vi: { close: "Đóng", cancel: "Huỷ", ok: "Đồng ý", done: "Xong", copied: "Đã copy", copyFail: "Không copy được", required: "Không được để trống", prev: "Trước", next: "Sau", image: "Ảnh", play: "Phát", pause: "Tạm dừng", seek: "Tua", decrease: "Giảm", increase: "Tăng", code: "Mã xác nhận", error: "Có lỗi xảy ra, thử lại" },
  en: { close: "Close", cancel: "Cancel", ok: "OK", done: "Done", copied: "Copied", copyFail: "Couldn't copy", required: "Required", prev: "Previous", next: "Next", image: "Image", play: "Play", pause: "Pause", seek: "Seek", decrease: "Decrease", increase: "Increase", code: "Verification code", error: "Something went wrong. Try again." },
};
const t = (k) => {
  const lang = (document.documentElement.lang || "").toLowerCase().startsWith("vi") ? "vi" : "en";
  return STRINGS[lang][k] ?? STRINGS.en[k] ?? k;
};

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Content: a Node is used as is; a string is parsed as HTML (escape user data yourself with Tessera.esc).
function toNode(c) {
  if (c == null || c === false) return document.createDocumentFragment();
  if (c instanceof Node) return c;
  const tpl = document.createElement("template");
  tpl.innerHTML = String(c);
  return tpl.content;
}

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion() ? 0 : ms));
let uid = 0;
const nextId = (p) => `${p}-${++uid}`;

// Lock page scrolling while an overlay is open (nesting-aware counter)
const scrollLock = {
  n: 0,
  on() { if (this.n++ === 0) document.documentElement.classList.add("tess-locked"); },
  off() { this.n = Math.max(0, this.n - 1); if (!this.n) document.documentElement.classList.remove("tess-locked"); },
};

// On-screen keyboard (iOS): follow visualViewport so the keyboard never covers a sheet
function trackKeyboard(el) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const f = () => {
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    el.style.setProperty("--tess-kb", kb > 80 ? `${kb}px` : "0px");
  };
  vv.addEventListener("resize", f);
  vv.addEventListener("scroll", f);
  f();
  return () => { vv.removeEventListener("resize", f); vv.removeEventListener("scroll", f); el.style.removeProperty("--tess-kb"); };
}

// Letter avatars: colour is stable per seed
const AVATAR_COLORS = ["#e8590c", "#2f9e44", "#1c7ed6", "#9c36b5", "#d6336c", "#0c8599", "#e67700", "#5f3dc4", "#c2255c", "#2b8a3e"];
function initials(name) {
  const n = String(name || "?").trim();
  const p = n.split(/[\s@._-]+/).filter(Boolean);
  return ((p.length > 1 ? p[0][0] + p[p.length - 1][0] : n.slice(0, 2)) || "?").toUpperCase();
}
function avatarColor(seed) {
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
function avatar(name, { seed = name, size = "", img = "" } = {}) {
  const cls = size ? ` tess-avatar--${size}` : "";
  const inner = img ? `<img src="${esc(img)}" alt="" loading="lazy">` : esc(initials(name));
  return `<span class="tess-avatar${cls}" style="--tess-avatar-bg:${avatarColor(seed)}" aria-hidden="true">${inner}</span>`;
}

// ── Drag gestures (touch): follow one finger, then decide on release ──
// dragGesture(el, start): on each touchstart, start(e) returns null (ignore this touch) or one config per axis
//   { x: { dir, onDrag(d), onEnd(d, v) }, y: { … } }
// The first ~8px of movement picks the axis the finger mostly moves along. If that axis has no config, or the finger
// moves against `dir` (1 = right/down only, -1 = left/up only, 0 = both), the touch is left to the browser (scrolling).
// d = distance in px along the axis (clamped to dir); v = release speed in px/ms (signed). A second finger or a
// touchcancel ends the drag with onEnd(0, 0), so the element snaps back.
function dragGesture(el, start, { slop = 8 } = {}) {
  let s = null;
  const finish = (d, v) => { const c = s?.cfg; s = null; c?.onEnd?.(d, v); };
  el.addEventListener("touchstart", (e) => {
    if (s?.cfg) finish(0, 0);
    s = null;
    if (e.touches.length !== 1) return;
    const axes = start(e);
    if (!axes) return;
    const p = e.touches[0];
    s = { axes, x0: p.clientX, y0: p.clientY, cfg: null, d: 0, pd: 0, pt: e.timeStamp, v: 0 };
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (!s) return;
    if (e.touches.length !== 1) { finish(0, 0); return; }
    const p = e.touches[0];
    const dx = p.clientX - s.x0, dy = p.clientY - s.y0;
    if (!s.cfg) {
      if (Math.abs(dx) < slop && Math.abs(dy) < slop) return;
      const axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      const cfg = s.axes[axis], raw = axis === "x" ? dx : dy;
      if (!cfg || (cfg.dir && Math.sign(raw) !== cfg.dir)) { s = null; return; }
      s.axis = axis; s.cfg = cfg; s.base = Math.sign(raw) * slop;
    }
    let d = (s.axis === "x" ? dx : dy) - s.base;
    if (s.cfg.dir > 0) d = Math.max(0, d);
    if (s.cfg.dir < 0) d = Math.min(0, d);
    const dt = e.timeStamp - s.pt;
    if (dt > 0) { s.v = 0.8 * ((d - s.pd) / dt) + 0.2 * s.v; s.pd = d; s.pt = e.timeStamp; }
    s.d = d;
    s.cfg.onDrag?.(d);
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  el.addEventListener("touchend", (e) => {
    if (!s?.cfg) { s = null; return; }
    finish(s.d, e.timeStamp - s.pt > 100 ? 0 : s.v);   // finger stopped before lifting → no fling
  });
  el.addEventListener("touchcancel", () => { if (s?.cfg) finish(0, 0); s = null; });
}

// May a drag along `axis` in direction `dir` start at `target`? Not from a form control or .tess-no-drag, and not
// where a scroll container between target and root can still scroll that way (that touch scrolls it instead).
function canDragFrom(target, root, axis, dir) {
  if (target.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false']), .tess-no-drag")) return false;
  for (let n = target; n && n !== root.parentElement; n = n.parentElement) {
    const size = axis === "x" ? n.scrollWidth - n.clientWidth : n.scrollHeight - n.clientHeight;
    if (size < 2) continue;
    const ov = getComputedStyle(n)[axis === "x" ? "overflowX" : "overflowY"];
    if (ov !== "auto" && ov !== "scroll") continue;
    const pos = Math.abs(axis === "x" ? n.scrollLeft : n.scrollTop);
    if (dir === 0 || (dir > 0 ? pos > 1 : pos < size - 1)) return false;
  }
  return true;
}

// Release decision shared by every "drag to dismiss": far enough, or flicked fast enough the same way
const flung = (d, v, far = 120) => Math.abs(d) > far || (Math.abs(v) > 0.5 && Math.abs(d) > 20 && Math.sign(v) === Math.sign(d));

// ── Server-rendered markup (1.9) ──
// Elements that enhance markup the app rendered must not write to the DOM before a framework hydrates it. Two rules:
// 1. Wait until the parser is done with the element's children (a script in <head> upgrades an element before its
//    children exist): done when the document is parsed or any node follows the element's subtree.  2. Write an attribute / text only when it differs from what is there (`setAttr`, `setText`,
//    `setFlag`), so markup rendered in the documented initial state gets zero writes.
function whenParsed(el, f) {
  let n = el;
  while (n && !n.nextSibling) n = n.parentNode;
  if (document.readyState !== "loading" || n) f();
  else document.addEventListener("DOMContentLoaded", f, { once: true });
}
function setAttr(el, name, value) {
  if (value == null || value === false) { if (el.hasAttribute(name)) el.removeAttribute(name); }
  else if (el.getAttribute(name) !== String(value)) el.setAttribute(name, value);
}
const setFlag = (el, prop, on) => { if (el[prop] !== on) el[prop] = on; };
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
