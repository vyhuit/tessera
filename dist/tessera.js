/*! Tessera 1.9.0 — JS · MIT License · https://tessera.trustedhub.qzz.io */
(() => {
"use strict";
const VERSION = "1.9.0";
const STYLES = ["modern","classic","bold","soft","minimal"];
if (window.Tessera) { if (window.Tessera.version !== VERSION) console.warn("[tessera] " + window.Tessera.version + " already loaded, ignoring " + VERSION); return; }
// ─── util.js ───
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

// ─── icons.js ───
// ── Tessera icon set: 24px grid, 2px stroke, round caps. Drawn in-house, MIT. ──
// Use: <tess-icon name="refresh"></tess-icon>  ·  Tessera.icon("refresh") → <svg> string
// Add an icon: one line in ICONS (the markup inside <svg>); a leading `fill:` makes it a filled icon.
const ICONS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  "chevron-right": '<path d="M9 6l6 6-6 6"/>',
  "chevron-left": '<path d="M15 6l-6 6 6 6"/>',
  "chevron-down": '<path d="M6 9l6 6 6-6"/>',
  "chevron-up": '<path d="M6 15l6-6 6 6"/>',
  "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
  "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  "arrow-up": '<path d="M12 19V5M6 11l6-6 6 6"/>',
  "arrow-down": '<path d="M12 5v14M6 13l6 6 6-6"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5L6 19.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  "star-fill": 'fill:<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/>',
  home: '<path d="M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  chart: '<path d="M5 20v-8M12 20V5M19 20v-5"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.7 2.8 2.4 3 5.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.8-4 3.9-6.5 8-6.5s7.2 2.5 8 6.5"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
  network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M11 7.3L6.2 16.8M13 7.3l4.8 9.5M7.5 19h9"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L19 4M16 7l2.5 2.5M13.5 9.5l2 2"/>',
  logout: '<path d="M9 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3M15 16l4-4-4-4M19 12H9"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7M10 11v6M14 11v6"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  more: 'fill:<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.2"/>',
  alert: '<path d="M10.3 4.3L2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5M12 17.2v.2"/>',
  "alert-circle": '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.2"/>',
  "check-circle": '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 10"/>',
  "x-circle": '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  server: '<rect x="3.5" y="4" width="17" height="7" rx="2"/><rect x="3.5" y="13" width="17" height="7" rx="2"/><path d="M7.5 7.5h.01M7.5 16.5h.01"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  package: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="11" rx="2.5"/><path d="M16 13.5h.01"/>',
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.4-1.3-1.6-1.3-2.8 0-1 .8-1.7 1.8-1.7h2.2a4 4 0 0 0 4-4c0-3.9-3.8-6.8-8.5-6.8z"/><path d="M7.5 12h.01M9.5 8h.01M14 7.5h.01"/>',
  bot: '<rect x="4.5" y="8" width="15" height="11.5" rx="3"/><path d="M12 4.8V8M9.5 13.5h.01M14.5 13.5h.01M9.5 16.5h5M2.5 12.5v3.5M21.5 12.5v3.5"/><circle cx="12" cy="3.8" r="1"/>',
  book: '<path d="M4.5 18.5V5.5a2 2 0 0 1 2-2h13v13.5h-13a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13"/><path d="M9 8h6"/>',
  receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  heart: '<path d="M12 20s-8-4.7-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.3 12 20 12 20z"/>',
  kanban: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8 8v8M12 8v4M16 8v6"/>',
  cloud: '<path d="M7.2 18.5h10.3a4 4 0 0 0 .7-7.9 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7.2 18.5z"/>',
  // media
  play: 'fill:<path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z"/>',
  pause: 'fill:<rect x="6" y="5" width="4.2" height="14" rx="1.3"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.3"/>',
  "skip-back": '<path d="M18 6v12l-8.5-6zM6 6v12"/>',
  "skip-forward": '<path d="M6 6v12l8.5-6zM18 6v12"/>',
  video: '<rect x="3" y="6" width="12.5" height="12" rx="2.5"/><path d="M15.5 10.5l5-3v9l-5-3"/>',
  film: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8 3.5v17M16 3.5v17M3.5 8H8M3.5 12H8M3.5 16H8M16 8h4.5M16 12h4.5M16 16h4.5"/>',
  volume: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  "volume-off": '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  camera: '<path d="M4.5 8h3l1.6-2.5h5.8L16.5 8h3a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8z"/><circle cx="12" cy="13" r="3.4"/>',
  // editing
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
  rotate: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  "flip-horizontal": '<path d="M12 3v18"/><path d="M9 7L3.5 17H9zM15 7l5.5 10H15z"/>',
  crop: '<path d="M6 2.5V18h15.5M2.5 6H18v15.5"/>',
  "zoom-in": '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2M8.2 11h5.6M11 8.2v5.6"/>',
  "zoom-out": '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2M8.2 11h5.6"/>',
  maximize: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  minimize: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/>',
  // navigation & lists
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  filter: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
  sort: '<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/>',
  "eye-off": '<path d="M3 3l18 18M10.6 5.2A9.9 9.9 0 0 1 12 5c5.2 0 8.6 4.6 9.5 7-.4 1-1.2 2.4-2.4 3.7M6.6 6.6C4.4 8 3 10.2 2.5 12c.9 2.4 4.3 7 9.5 7 1.8 0 3.3-.5 4.6-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  send: '<path d="M4 12L20 4l-6.5 16-2.5-6.5z"/><path d="M11 13.5L20 4"/>',
  paperclip: '<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.1-8.1a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.3-7.3"/>',
  "map-pin": '<path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.6 6.6a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.4"/>',
  folder: '<path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2.5H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  file: '<path d="M6 3.5h8l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M14 3.5V8h4.5"/>',
  bookmark: '<path d="M6.5 4.5A1 1 0 0 1 7.5 3.5h9a1 1 0 0 1 1 1V20l-5.5-4-5.5 4z"/>',
  share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/>',
  flag: '<path d="M5 21V4M5 4.5c4-2 7 2 14 0v9c-7 2-10-2-14 0"/>',
  cart: '<path d="M3 4h2.5l2.2 11h10.6l2-8H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  pin: '<path d="M9 3.5h6M10 3.5v6l-3 4h10l-3-4v-6M12 13.5V21"/>',
  tessera: 'fill:<rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3" width="8" height="8" rx="2.2" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2.2" opacity=".55"/><rect x="13.6" y="13.6" width="6.8" height="6.8" rx="1.8" transform="rotate(12 17 17)"/>',
};

function icon(name, attrs = "") {
  const raw = ICONS[name];
  if (raw == null) return "";
  const fill = raw.startsWith("fill:");
  const body = fill ? raw.slice(5) : raw;
  const paint = fill
    ? 'fill="currentColor" stroke="none"'
    : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg viewBox="0 0 24 24" ${paint} aria-hidden="true" focusable="false" ${attrs}>${body}</svg>`;
}

// <tess-icon> draws its <svg> into an open shadow root and sets no attributes on itself, so markup rendered on a
// server (Next.js, SvelteKit, Astro) keeps exactly the light DOM and attributes it was sent with: hydration finds
// what it rendered. Size comes from the element's box (CSS on `tess-icon`), colour from `color` (currentColor).
// Style the drawing from outside with `tess-icon::part(svg)` or `--tess-icon-stroke` (stroke width, default 2).
// Accessibility goes through ElementInternals: `label` → role img + that name, no label → hidden from screen readers.
// Browsers without ARIA on ElementInternals get the attributes instead (role/aria-label/aria-hidden), as before 1.8.
const ICON_SHEET = (() => {
  try {
    const s = new CSSStyleSheet();
    s.replaceSync(":host{display:inline-block}svg{display:block;width:100%;height:100%}svg[stroke=currentColor]{stroke-width:var(--tess-icon-stroke,2)}");
    return s;
  } catch { return null; }
})();
const ARIA_INTERNALS = typeof ElementInternals !== "undefined" && "role" in ElementInternals.prototype;

class TessIcon extends HTMLElement {
  static observedAttributes = ["name", "label"];
  #root = null;
  #internals = null;
  connectedCallback() { this.#render(); }
  attributeChangedCallback() { if (this.#root || this.isConnected) this.#render(); }
  #render() {
    if (!this.#root) {
      this.#root = this.shadowRoot || this.attachShadow({ mode: "open" });
      if (ICON_SHEET) this.#root.adoptedStyleSheets = [ICON_SHEET];
      if (ARIA_INTERNALS) { try { this.#internals = this.attachInternals(); } catch { this.#internals = null; } }
    }
    this.#root.innerHTML = icon(this.getAttribute("name"), 'part="svg"');
    const svg = this.#root.firstElementChild;
    if (svg && !ICON_SHEET) Object.assign(svg.style, { display: "block", width: "100%", height: "100%" });   // CSSOM: allowed by a strict CSP
    const label = this.getAttribute("label");
    const int = this.#internals;
    if (int) {
      int.role = label ? "img" : null;
      int.ariaLabel = label || null;
      int.ariaHidden = label ? null : "true";
    } else if (label) { this.setAttribute("role", "img"); this.setAttribute("aria-label", label); this.removeAttribute("aria-hidden"); }
    else this.setAttribute("aria-hidden", "true");
  }
}

// ─── toast.js ───
// ── Toast: short self-dismissing message ──
//   Tessera.toast("Saved")  ·  Tessera.toast("Network error", { tone: "bad" })
//   Tessera.toast("Deleted", { action: { label: "Undo", onClick: undo } })
// Swipe it sideways or up to dismiss early; hovering pauses the timer.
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
  el.addEventListener("pointerleave", () => { if (!gone) { clearTimeout(timer); timer = setTimeout(dismiss, 1200); } });
  // Swipe sideways or up to dismiss
  const along = (axis, dir) => ({
    dir,
    onDrag: (d) => {
      clearTimeout(timer);
      el.classList.add("is-dragging");
      el.style.translate = axis === "x" ? `${d}px 0` : `0 ${Math.min(0, d)}px`;
      el.style.opacity = String(Math.max(0.2, 1 - Math.abs(d) / 160));
    },
    onEnd: (d, v) => {
      el.classList.remove("is-dragging");
      if (flung(d, v, 60)) {
        el.style.translate = axis === "x" ? `${Math.sign(d) * 120}% 0` : "0 -150%";
        dismiss();
      } else {
        el.style.translate = ""; el.style.opacity = "";
        timer = setTimeout(dismiss, 1200);
      }
    },
  });
  dragGesture(el, (e) => (e.target.closest("button") ? null : { x: along("x", 0), y: along("y", -1) }));
  let gone = false;
  async function dismiss() {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    el.style.opacity = "";
    el.classList.remove("is-in");
    await wait(260);
    el.remove();
    if (!host.children.length && host.popover) { try { host.hidePopover(); } catch { /* ignore */ } }
  }
  return { dismiss };
}

// ─── sheet.js ───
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

// ─── viewer.js ───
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

// ─── dialog.js ───
// ── Dialog: replaces window.alert / confirm / prompt (styled, non-blocking, animated) ──
//   if (await Tessera.confirm({ title: "Cancel plan?", text: "…", confirmLabel: "Cancel plan", tone: "danger" })) …
//   const v = await Tessera.prompt({ title: "Quota", label: "Tokens / day", inputmode: "numeric", validate: (v) => … });
//   await Tessera.alert("Saved");
// Esc or a click outside cancels (confirm → false, prompt → null).
// Async confirm (opt-in): onConfirm(value) runs when the user confirms (prompt: after validation, with the text).
//   While it runs the buttons are disabled and the confirm button shows a spinner; Esc/outside do nothing.
//   Resolved → the dialog closes with its usual value (true / the text), unless it resolved to false or { keepOpen: true }.
//   Rejected/thrown → the dialog stays open and shows the error's message (prompt: under the field).
//   if (await Tessera.confirm({ title: "Delete?", tone: "danger", onConfirm: () => api.delete(id) })) toast("Deleted");
const TONE_ICON = { danger: ["bad", "alert"], warn: ["warn", "alert-circle"], ok: ["ok", "check-circle"], info: ["info", "info"] };

function dialog({ title = "", text = "", icon = null, tone = "", input = null, actions = [], stack = false, onConfirm = null }) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    const tid = nextId("tess-dlg");
    d.className = "tess-dialog";
    d.setAttribute("aria-labelledby", tid);
    d.setAttribute("role", tone === "danger" ? "alertdialog" : "dialog");
    const [toneVar, toneIcon] = TONE_ICON[tone] || [];
    const ic = icon === false ? "" : icon || toneIcon;
    d.innerHTML = `<form class="tess-dialog__panel" method="dialog" novalidate ${toneVar ? `style="--tone:var(--tess-color-${toneVar})"` : ""}>
      ${ic ? `<div class="tess-dialog__icon">${icon_(ic)}</div>` : ""}
      <h2 class="tess-dialog__title" id="${tid}" tabindex="-1">${esc(title)}</h2>
      ${text ? `<p class="tess-dialog__text">${esc(text)}</p>` : ""}
      ${input ? `<label class="tess-field tess-dialog__field">${input.label ? `<span class="tess-field__label">${esc(input.label)}</span>` : ""}
        <input class="tess-input" name="v" autocomplete="off" type="${esc(input.type || "text")}" ${input.inputmode ? `inputmode="${esc(input.inputmode)}"` : ""}
          placeholder="${esc(input.placeholder || "")}" value="${esc(input.value ?? "")}">
        <span class="tess-field__error" hidden></span>${input.hint ? `<span class="tess-field__hint">${esc(input.hint)}</span>` : ""}</label>` : ""}
      ${onConfirm && !input ? `<p class="tess-dialog__error" role="alert" hidden></p>` : ""}
      <div class="tess-dialog__actions${stack ? " tess-dialog__actions--stack" : ""}"></div></form>`;
    const form = d.querySelector("form");
    const inp = d.querySelector("input");
    const err = d.querySelector(".tess-field__error");
    const box = d.querySelector(".tess-dialog__actions");
    let settled = false, busy = false;
    const finish = async (value) => {
      if (settled || busy) return;
      settled = true;
      d.classList.remove("is-open");
      await wait(160);
      d.close(); d.remove(); scrollLock.off();
      resolve(value);
    };
    const showError = (msg) => {
      const box_ = inp ? err : d.querySelector(".tess-dialog__error");
      box_.textContent = msg; box_.hidden = false;
      if (inp) { inp.setAttribute("aria-invalid", "true"); inp.focus(); }
    };
    let subBtn = null;
    for (const a of actions) {
      const b = document.createElement("button");
      b.type = a.submit ? "submit" : "button";
      b.className = `tess-btn ${a.className || "tess-btn--secondary"}`;
      b.textContent = a.label;
      if (!a.submit) b.addEventListener("click", () => finish(a.value));
      else subBtn = b;
      box.append(b);
    }
    // confirmed: run onConfirm (busy) when given, then close with `value`
    const confirmWith = async (value) => {
      if (!onConfirm) return finish(value);
      busy = true;
      const errEl = inp ? err : d.querySelector(".tess-dialog__error");
      errEl.hidden = true;
      const others = [...box.querySelectorAll("button")].filter((x) => x !== subBtn);
      others.forEach((x) => { x.disabled = true; });
      if (inp) inp.readOnly = true;
      subBtn.classList.add("is-busy"); subBtn.setAttribute("aria-busy", "true");
      let r, failed = false;
      try { r = await onConfirm(value); } catch (e) { failed = true; r = e; }
      busy = false;
      others.forEach((x) => { x.disabled = false; });
      if (inp) inp.readOnly = false;
      subBtn.classList.remove("is-busy"); subBtn.removeAttribute("aria-busy");
      if (failed) return showError((r && r.message) || (typeof r === "string" && r) || t("error"));
      if (r === false || r?.keepOpen) return;
      finish(value);
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (busy) return;
      const sub = actions.find((a) => a.submit);
      if (!sub) return;
      if (inp) {
        const v = inp.value;
        const msg = input.required && !v.trim() ? t("required") : input.validate?.(v) || "";
        if (msg) { showError(msg); return; }
        confirmWith(v);
      } else confirmWith(sub.value);
    });
    inp?.addEventListener("input", () => { err.hidden = true; inp.removeAttribute("aria-invalid"); });
    d.addEventListener("cancel", (e) => { e.preventDefault(); finish(actions.find((a) => a.cancel)?.value ?? null); });
    d.addEventListener("click", (e) => { if (e.target === d) finish(actions.find((a) => a.cancel)?.value ?? null); });
    document.body.append(d);
    scrollLock.on();
    d.showModal();
    (inp || d.querySelector(`#${tid}`)).focus();
    if (inp) inp.select();
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("is-open")));
  });
}
const icon_ = (n) => icon(n);
const asOpts = (o) => (typeof o === "string" ? { title: o } : o || {});

function alert_(o) {
  o = asOpts(o);
  return dialog({ ...o, actions: [{ label: o.okLabel || t("ok"), value: true, submit: true, cancel: true, className: "" }] });
}
function confirm_(o) {
  o = asOpts(o);
  const danger = o.tone === "danger";
  return dialog({ ...o, actions: [
    { label: o.cancelLabel || t("cancel"), value: false, cancel: true },
    { label: o.confirmLabel || t("ok"), value: true, submit: true, className: danger ? "tess-btn--danger" : "" },
  ] });
}
function prompt_(o) {
  o = asOpts(o);
  const input = { label: o.label, value: o.value, placeholder: o.placeholder, type: o.type, inputmode: o.inputmode, hint: o.hint, validate: o.validate, required: o.required };
  return dialog({ ...o, icon: o.icon ?? false, input, actions: [
    { label: o.cancelLabel || t("cancel"), value: null, cancel: true },
    { label: o.confirmLabel || t("ok"), submit: true, className: "" },
  ] });
}
// Pick one of several options (action sheet): await Tessera.choose({ title, options: [{label, value, tone}] })
function choose(o) {
  o = asOpts(o);
  return dialog({ ...o, icon: o.icon ?? false, stack: true, actions: [
    ...(o.options || []).map((x) => ({ label: x.label, value: x.value, className: x.tone === "danger" ? "tess-btn--danger-soft" : "tess-btn--tinted" })),
    { label: o.cancelLabel || t("cancel"), value: null, cancel: true },
  ] });
}

// ─── controls.js ───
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

// ─── forms.js ───
// ── Number entry and input-group helpers: <tess-stepper>, Tessera.money(), <tess-pin>, data-tess-clear, data-tess-reveal ──

const decimalsOf = (n) => { const s = String(n); const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; };
const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
// Write an input's value through the prototype setter. React tracks writes to the instance's .value, so a plain write
// followed by an "input" event never reaches a controlled input's onChange (1.9).
const NATIVE_VALUE = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
const setValue = (input, v) => NATIVE_VALUE.call(input, v);

// Press and hold repeats: first repeat after 400ms, then faster (120ms → 40ms)
function holdRepeat(btn, step) {
  let timer = 0, n = 0;
  const stop = () => { clearTimeout(timer); timer = 0; };
  const tick = () => { if (btn.disabled) return stop(); step(); n++; timer = setTimeout(tick, Math.max(40, 120 - n * 8)); };
  btn.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || btn.disabled) return;
    btn.setPointerCapture?.(e.pointerId);
    n = 0; step(); btn._held = true;
    timer = setTimeout(tick, 400);
  });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) btn.addEventListener(ev, stop);
  // Keyboard / assistive tech: a click without a pointerdown before it
  btn.addEventListener("click", () => { if (btn._held) { btn._held = false; return; } step(); });
}

// <tess-stepper [size="sm"] [unit="kg"]><input type="number" min max step value aria-label></tess-stepper>
// Adds −/+ buttons. Values are clamped to min/max and rounded to the step's decimals. The input fires "input" on
// each step and "change" when a press ends, like typing. .value / .valueAsNumber proxy the input.
// Server rendering (1.9): render the buttons (and unit) yourself and the element only wires them up — no node is
// added, no attribute set while the markup matches the value (`disabled` on − at min / + at max):
//   <tess-stepper unit="kg">
//     <button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Decrease"><tess-icon name="minus"></tess-icon></button>
//     <input type="number" inputmode="decimal" name="kg" min="0" max="300" step="2.5" value="40" aria-label="Weight">
//     <span class="tess-stepper__unit" aria-hidden="true">kg</span>
//     <button type="button" class="tess-stepper__btn" tabindex="-1" aria-label="Increase"><tess-icon name="plus"></tess-icon></button>
//   </tess-stepper>
// The value is submitted by the <input> (give it a `name`).
class TessStepper extends HTMLElement {
  connectedCallback() { if (!this._ready) whenParsed(this, () => this.#init()); }
  #init() {
    if (this._ready || !this.isConnected) return;
    const input = this.querySelector("input");
    if (!input) return;
    this._ready = true;
    this.input = input;
    const own = [...this.children].filter((c) => c.classList.contains("tess-stepper__btn"));
    const wire = (b, dir) => {
      holdRepeat(b, () => this.step(dir));
      b.addEventListener("pointerup", () => fire(input, "change"));
      return b;
    };
    if (own.length >= 2) {
      // Server markup: first button is −, last is +
      this.dec = wire(own[0], -1); this.inc = wire(own[own.length - 1], 1);
    } else {
      if (!input.hasAttribute("inputmode")) input.inputMode = decimalsOf(input.step || 1) ? "decimal" : "numeric";
      const mk = (dir) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tess-stepper__btn"; b.tabIndex = -1;   // the input owns keyboard focus (↑ ↓)
        b.setAttribute("aria-label", t(dir < 0 ? "decrease" : "increase"));
        b.innerHTML = icon(dir < 0 ? "minus" : "plus");
        return wire(b, dir);
      };
      this.dec = mk(-1); this.inc = mk(1);
      input.before(this.dec);
      input.after(this.inc);
      const unit = this.getAttribute("unit");
      if (unit) { const u = document.createElement("span"); u.className = "tess-stepper__unit"; u.textContent = unit; u.setAttribute("aria-hidden", "true"); this.inc.before(u); }
    }
    input.addEventListener("input", () => this.#sync());
    input.addEventListener("change", () => { this.#clampInput(); this.#sync(); });
    input.addEventListener("keydown", (e) => {
      // type="text" inputs get ↑ ↓ too
      if (input.type === "number" || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault(); this.step(e.key === "ArrowUp" ? 1 : -1); fire(input, "change");
    });
    this.#sync();
  }
  #num(attr, def) { const v = parseFloat(this.input.getAttribute(attr)); return Number.isFinite(v) ? v : def; }
  get min() { return this.#num("min", -Infinity); }
  get max() { return this.#num("max", Infinity); }
  get stepSize() { const s = this.#num("step", 1); return s > 0 ? s : 1; }
  get valueAsNumber() { const v = parseFloat(String(this.input.value).replace(",", ".")); return Number.isFinite(v) ? v : null; }
  get value() { return this.input?.value ?? ""; }
  set value(v) { setValue(this.input, v); this.#clampInput(); this.#sync(); }
  #fmt(v) { return String(Number(v.toFixed(Math.max(decimalsOf(this.stepSize), decimalsOf(this.min === -Infinity ? 0 : this.min))))); }
  #clampInput() {
    const v = this.valueAsNumber;
    if (v == null) return;
    const c = Math.min(this.max, Math.max(this.min, v));
    if (c !== v) setValue(this.input, this.#fmt(c));
  }
  // Move by n steps (n = 1, -1, 5…). Returns the new value.
  step(n = 1) {
    const cur = this.valueAsNumber ?? (n > 0 ? Math.max(this.min, 0) - this.stepSize : Math.min(this.max, 0) + this.stepSize);
    const next = Math.min(this.max, Math.max(this.min, cur + n * this.stepSize));
    if (next !== this.valueAsNumber) { setValue(this.input, this.#fmt(next)); fire(this.input, "input"); }
    this.#sync();
    return next;
  }
  #sync() {
    const v = this.valueAsNumber;
    setFlag(this.dec, "disabled", this.input.disabled || (v != null && v <= this.min));
    setFlag(this.inc, "disabled", this.input.disabled || (v != null && v >= this.max));
  }
}

// ── Money / grouped number input ──
// const m = Tessera.money(input, { locale, decimals = 0, signed = false, submitRaw = true })
// Groups digits as you type (1234567 → 1,234,567 or 1.234.567 in vi), keeps the caret after the same digit,
// accepts pasted "1.234.567 ₫" or "1,234.50". A leading "-" counts only with signed (balances, adjustments).
// m.value → number | null; m.set(n); m.destroy().
// With submitRaw, the input's name moves to a hidden input that holds the plain number, so forms post 1234567.
// Markup shortcut: <input class="tess-input tess-input--num" data-tess-money data-decimals="2" data-signed>.
function numberSymbols(locale) {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  return { group: parts.find((p) => p.type === "group")?.value ?? ",", decimal: parts.find((p) => p.type === "decimal")?.value ?? "." };
}
function money(input, { locale, decimals, signed, submitRaw = true } = {}) {
  if (input._tessMoney) return input._tessMoney;
  locale = locale || input.dataset.locale || (document.documentElement.lang || "en").replace(/^vi$/i, "vi-VN");
  decimals = decimals ?? (input.dataset.decimals != null ? +input.dataset.decimals : 0);
  signed = signed ?? ("signed" in input.dataset);
  const { group, decimal } = numberSymbols(locale);
  const fmtInt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: true });
  input.inputMode = decimals ? "decimal" : "numeric";
  input.autocomplete = input.autocomplete || "off";
  let hidden = null;
  if (submitRaw && input.name) {
    hidden = Object.assign(document.createElement("input"), { type: "hidden", name: input.name });
    input.removeAttribute("name");
    input.after(hidden);
  }
  // Text → { int: "1234567", frac: "5" | null, neg }. While typing (strict) only the locale's decimal mark counts.
  // Pasted or initial text (loose): the last "." or "," is the decimal mark when at most `decimals` digits follow it
  // and it is not a thousands group (so a pasted "1.234.567 ₫" is one number and "1,234.50" keeps its cents).
  const parse = (s, loose = false) => {
    s = String(s ?? "");
    const neg = signed && /^\s*-/.test(s);
    let int = s, frac = null;
    if (decimals) {
      let idx = s.lastIndexOf(decimal);
      if (loose) {
        const j = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
        const after = s.slice(j + 1).replace(/\D/g, "");
        const many = s.split(s[j]).length > 2;
        idx = j >= 0 && !many && after.length <= decimals ? j : (s[j] === decimal ? j : -1);
      }
      if (idx >= 0) { int = s.slice(0, idx); frac = s.slice(idx + 1).replace(/\D/g, "").slice(0, decimals); }
    }
    return { int: int.replace(/\D/g, "").replace(/^0+(?=\d)/, ""), frac, neg };
  };
  const render = ({ int, frac, neg }) => {
    if (!int && frac == null) return neg ? "-" : "";
    const g = fmtInt.format(BigInt(int || "0"));
    return (neg ? "-" : "") + g + (frac != null ? decimal + frac : "");
  };
  const toNumber = (p) => (p.int || p.frac ? Number(`${p.neg ? "-" : ""}${p.int || "0"}.${p.frac || "0"}`) : null);
  const update = (e) => {
    // A typed "." or "," (phone keypads offer only one of them) becomes the locale's decimal mark
    if (decimals && e?.inputType === "insertText" && (e.data === "." || e.data === ",") && e.data !== decimal) {
      const c = input.selectionStart ?? input.value.length;
      input.value = input.value.slice(0, c - 1) + decimal + input.value.slice(c);
      input.setSelectionRange?.(c, c);
    }
    const before = input.value, caret = input.selectionStart ?? before.length;
    // Count significant characters (digits + the decimal mark) before the caret, then put the caret back after the same count
    const sig = (str) => (str.match(new RegExp(`[\\d${decimal === "." ? "\\." : decimal}]`, "g")) || []).length;
    const keep = sig(before.slice(0, caret));
    const p = parse(before, e?.inputType === "insertFromPaste" || e?.inputType === "insertReplacementText" || e === "loose");
    const after = render(p);
    if (after !== before) {
      input.value = after;
      let pos = 0, seen = 0;
      while (pos < after.length && seen < keep) { if (/\d/.test(after[pos]) || after[pos] === decimal) seen++; pos++; }
      if (document.activeElement === input) input.setSelectionRange(pos, pos);
    }
    const n = toNumber(p);
    input.dataset.value = n == null ? "" : String(n);
    if (hidden) hidden.value = input.dataset.value;
    return n;
  };
  input.addEventListener("input", update);
  const api = {
    input,
    get value() { const v = input.dataset.value; return v === "" || v == null ? null : Number(v); },
    set(n) {
      if (n == null || n === "" || !Number.isFinite(+n)) input.value = "";
      else { const [i, f] = Math.abs(+n).toFixed(decimals).split("."); input.value = render({ int: i, frac: decimals && f && +f ? f.replace(/0+$/, "") : null, neg: signed && +n < 0 }); }
      update("loose");
      return api;
    },
    format: (n) => (n == null ? "" : render({ int: String(Math.trunc(Math.abs(n))), frac: null, neg: n < 0 })),
    destroy() { input.removeEventListener("input", update); if (hidden) { input.name = hidden.name; hidden.remove(); } delete input._tessMoney; },
  };
  input._tessMoney = api;
  api.set(input.value ? toNumber(parse(input.value, true)) : null);
  return api;
}

// ── <tess-pin length="6" [name] [mask] [pattern="digits|alnum"] [disabled]> ──
// One real <input> sits over the cells, so paste, iOS/Android one-time-code autofill and screen readers all work.
// Fires "input" on each change and "complete" (detail.value) when every cell is filled.
// .value, .clear(), .error() (shake + clear, no shake with reduced motion), .focus().
// Server rendering (1.9): render the cells and the input yourself; the element then adds nothing and, while the
// input is empty and not focused, writes nothing (the active-cell mark is only painted while the input has focus):
//   <tess-pin length="6">
//     <span class="tess-pin__cell" aria-hidden="true"></span> ×6
//     <input type="text" name="code" autocomplete="one-time-code" inputmode="numeric" pattern="\d{6}"
//            spellcheck="false" autocapitalize="characters" aria-label="Verification code">
//   </tess-pin>
// The code is submitted by the <input> (give it a `name`).
class TessPin extends HTMLElement {
  static get observedAttributes() { return ["disabled"]; }
  connectedCallback() { if (!this._ready) whenParsed(this, () => this.#init()); }
  #init() {
    if (this._ready || !this.isConnected) return;
    this._ready = true;
    const n = Math.max(1, Math.min(12, parseInt(this.getAttribute("length"), 10) || 6));
    this.len = n;
    this.alnum = this.getAttribute("pattern") === "alnum";
    const own = [...this.children].find((c) => c.tagName === "INPUT");
    if (own) {
      // Server markup: use the cells and the input as rendered
      this.input = own;
      this.cells = [...this.children].filter((c) => c.classList.contains("tess-pin__cell"));
    } else {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.autocomplete = "one-time-code";
      inp.inputMode = this.alnum ? "text" : "numeric";
      // No maxLength: a pasted "123-456" or "12 34 56" is longer than the code until it is cleaned
      inp.spellcheck = false;
      inp.autocapitalize = "characters";
      if (!this.alnum) inp.pattern = `\\d{${n}}`;
      if (this.hasAttribute("name")) inp.name = this.getAttribute("name");
      inp.setAttribute("aria-label", this.getAttribute("aria-label") || this.getAttribute("label") || t("code"));
      this.input = inp;
      this.cells = Array.from({ length: n }, () => { const c = document.createElement("span"); c.className = "tess-pin__cell"; c.setAttribute("aria-hidden", "true"); return c; });
      this.replaceChildren(...this.cells, inp);
    }
    const inp = this.input;
    inp.addEventListener("input", () => this.#onInput());
    inp.addEventListener("focus", () => this.#paint());
    inp.addEventListener("blur", () => this.#paint());
    // Keep the caret at the end: cells are filled left to right
    inp.addEventListener("select", () => { const l = inp.value.length; if (inp.selectionStart !== l) inp.setSelectionRange(l, l); });
    this.attributeChangedCallback();
    this.#paint();
  }
  attributeChangedCallback() { if (this.input) setFlag(this.input, "disabled", this.hasAttribute("disabled")); }
  #clean(v) { return String(v).toUpperCase().replace(this.alnum ? /[^0-9A-Z]/g : /\D/g, "").slice(0, this.len); }
  #onInput() {
    const v = this.#clean(this.input.value);
    if (v !== this.input.value) this.input.value = v;
    this.removeAttribute("aria-invalid");
    this.#paint();
    if (v.length === this.len && v !== this._done) {
      this._done = v;
      this.dispatchEvent(new CustomEvent("complete", { bubbles: true, detail: { value: v } }));
    } else if (v.length < this.len) this._done = null;
  }
  #paint() {
    const v = this.input.value, mask = this.hasAttribute("mask"), focused = document.activeElement === this.input;
    const last = Math.min(this.len, this.cells.length) - 1;
    this.cells.forEach((c, i) => {
      setText(c, v[i] ? (mask ? "•" : v[i]) : "");
      // classList.toggle(name, false) on an element without a class attribute leaves it without one: no write
      if (c.classList.contains("is-filled") !== i < v.length) c.classList.toggle("is-filled", i < v.length);
      const active = focused && i === Math.min(v.length, last);
      if (c.classList.contains("is-active") !== active) c.classList.toggle("is-active", active);
    });
  }
  get value() { return this.input?.value ?? ""; }
  set value(v) { this.input.value = this.#clean(v); this._done = null; this.#onInput(); }
  clear() { this.input.value = ""; this._done = null; this.#paint(); return this; }
  focus() { this.input?.focus(); }
  error() {
    this.setAttribute("aria-invalid", "true");
    this.classList.remove("is-shaking");
    void this.offsetWidth;
    this.classList.add("is-shaking");
    setTimeout(() => this.classList.remove("is-shaking"), 400);
    this.clear(); this.focus();
    this.setAttribute("aria-invalid", "true");
    return this;
  }
}

// ── Input-group helpers (event delegation, no setup) ──
// <button data-tess-clear> clears the input in the same group (hidden while the input is empty).
// <button data-tess-reveal aria-label="Show password"> toggles type password ⇄ text, aria-pressed, eye ⇄ eye-off.
const groupInput = (btn) => btn.closest(".tess-input-group")?.querySelector(".tess-input-group__input");
document.addEventListener("click", (e) => {
  const clr = e.target.closest?.("[data-tess-clear]");
  if (clr) {
    const inp = groupInput(clr);
    if (!inp) return;
    inp.value = ""; fire(inp, "input"); fire(inp, "change"); inp.focus();
    return;
  }
  const rev = e.target.closest?.("[data-tess-reveal]");
  if (rev) {
    const inp = groupInput(rev);
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    rev.setAttribute("aria-pressed", String(show));
    const ic = rev.querySelector("tess-icon");
    if (ic) ic.setAttribute("name", show ? "eye-off" : "eye");
  }
});
const syncClear = (inp) => {
  const g = inp.closest?.(".tess-input-group");
  if (!g) return;
  for (const b of g.querySelectorAll("[data-tess-clear]")) b.hidden = !inp.value;
};
document.addEventListener("input", (e) => { if (e.target.classList?.contains("tess-input-group__input")) syncClear(e.target); });

function initForms(root = document) {
  for (const i of root.querySelectorAll(".tess-input-group__input")) syncClear(i);
  for (const i of root.querySelectorAll("input[data-tess-money]")) money(i);
  for (const b of root.querySelectorAll("[data-tess-reveal]")) if (!b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", "false");
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => initForms(), { once: true });
else queueMicrotask(() => initForms());

// ─── menu.js ───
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

// ─── tabs.js ───
// ── Tabs behaviour + range fill: plain markup, no element to register ──
// <div class="tess-tabs" role="tablist" aria-label="…">
//   <button role="tab" aria-controls="p-body" aria-selected="true">Body</button>
//   <button role="tab" aria-controls="p-light">Light</button>
// </div>
// <section role="tabpanel" id="p-body">…</section><section role="tabpanel" id="p-light" hidden>…</section>
// Click / ← → Home End select a tab: aria-selected + roving tabindex, its panel shown, the others get [hidden].
// Fires a bubbling "tess-tab" event on the tablist: detail { tab, id, panel, reselect } (reselect = it was already open).
// Select from code: Tessera.selectTab(tabElement).
function selectTab(tab, { focus = false, reselect = false } = {}) {
  const list = tab?.closest('[role="tablist"]');
  if (!list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')].filter((t) => t.closest('[role="tablist"]') === list);
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    const p = t.getAttribute("aria-controls") && document.getElementById(t.getAttribute("aria-controls"));
    if (p) p.hidden = !on;
  }
  if (focus) tab.focus();
  const panel = document.getElementById(tab.getAttribute("aria-controls") || "") || null;
  list.dispatchEvent(new CustomEvent("tess-tab", { bubbles: true, detail: { tab, id: tab.getAttribute("aria-controls") || tab.dataset.value || "", panel, reselect } }));
}
function initTablist(list) {
  if (list._tessTabs) return;
  list._tessTabs = true;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const on = tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0];
  for (const t of tabs) {
    if (t.tagName === "BUTTON" && !t.getAttribute("type")) t.type = "button";
    t.setAttribute("aria-selected", String(t === on));
    t.tabIndex = t === on ? 0 : -1;
    const p = t.getAttribute("aria-controls") && document.getElementById(t.getAttribute("aria-controls"));
    if (p) { p.hidden = t !== on; if (!p.hasAttribute("tabindex")) p.tabIndex = 0; if (!p.getAttribute("aria-labelledby") && t.id) p.setAttribute("aria-labelledby", t.id); }
  }
}
const initAllTabs = (root = document) => root.querySelectorAll?.('[role="tablist"]').forEach(initTablist);
document.addEventListener("click", (e) => {
  const tab = e.target.closest?.('[role="tablist"] [role="tab"]');
  if (!tab || tab.disabled || tab.getAttribute("aria-disabled") === "true") return;
  initTablist(tab.closest('[role="tablist"]'));
  selectTab(tab, { reselect: tab.getAttribute("aria-selected") === "true" });
});
document.addEventListener("keydown", (e) => {
  const tab = e.target.closest?.('[role="tablist"] [role="tab"]');
  if (!tab || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
  const list = tab.closest('[role="tablist"]');
  const vertical = list.getAttribute("aria-orientation") === "vertical";
  if (!vertical && (e.key === "ArrowUp" || e.key === "ArrowDown")) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')].filter((t) => !t.disabled);
  const i = tabs.indexOf(tab);
  const next = e.key === "Home" ? tabs[0] : e.key === "End" ? tabs.at(-1)
    : tabs[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + tabs.length) % tabs.length];
  e.preventDefault();
  initTablist(list);
  selectTab(next, { focus: true });
});

// Range fill: the coloured part of .tess-range (WebKit has no ::range-progress)
function syncRange(el) {
  const min = Number(el.min || 0), max = Number(el.max || 100), v = Number(el.value);
  const p = max > min ? ((v - min) / (max - min)) * 100 : 0;
  const want = `${Math.max(0, Math.min(100, p))}%`, cur = el.style.getPropertyValue("--tess-range-fill");
  // Write only on change; 0% is the CSS default, so a server-rendered slider at its minimum needs no style (1.9)
  if (cur ? cur.trim() !== want : want !== "0%") el.style.setProperty("--tess-range-fill", want);
}
document.addEventListener("input", (e) => { if (e.target.classList?.contains("tess-range")) syncRange(e.target); });
const initAllRanges = (root = document) => root.querySelectorAll?.(".tess-range").forEach(syncRange);
const onReady = (f) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", f, { once: true }) : f());
onReady(() => { initAllTabs(); initAllRanges(); });

// ─── workspace.js ───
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

// ─── player.js ───
// ── <tess-player>: play/pause + seek + time for any media ──
// <video id="v" src="…"></video>
// <tess-player for="v"></tess-player>                          ← bind an <audio>/<video> by id
// player.media = controller                                     ← or anything with the same shape:
//   { paused, play(), pause(), currentTime (get/set), duration }   (a scene engine, a Web Audio clock, a game loop…)
// player.update({ time, duration, playing })                    ← or drive it by hand (no media) and listen to events
// Events (bubbling): "tess-toggle" detail { playing } · "tess-seek" detail { time } — fired for user actions in every mode.
// Attributes: precision="1" (decimals of seconds shown, default 0) · disabled.
// Anything you put inside <tess-player> (a volume button, a speed select…) is kept and shown at the end of the bar.
// Keys while focus is in the bar: Space/K play-pause, J/L −/+ 5 s; the slider has the usual arrow keys.
// Server rendering (1.9): render the bar yourself (extra controls go inside .tess-player__extra) and
// the element only wires it up; nothing is added or changed until there is something to play:
//   <tess-player for="v">
//     <div class="tess-player">
//       <button class="tess-icon-btn tess-player__play" type="button" aria-label="Play" disabled><tess-icon name="play"></tess-icon></button>
//       <span class="tess-player__time tess-player__cur">0:00</span>
//       <input class="tess-range tess-range--sm tess-player__seek" type="range" min="0" max="0" step="any" value="0" aria-label="Seek" disabled>
//       <span class="tess-player__time tess-player__dur">0:00</span>
//       <span class="tess-player__extra" hidden></span>
//     </div>
//   </tess-player>
// (precision="1" → "0:00.0"; the labels may be in any language — they change only when the state changes.)
class TessPlayer extends HTMLElement {
  _state = { time: 0, duration: 0, playing: false };
  connectedCallback() {
    if (!this._ready) whenParsed(this, () => this.#init());
    else this.#start();
  }
  #init() {
    if (this._ready || !this.isConnected) return;
    this._ready = true;
    let bar = [...this.children].find((c) => c.classList.contains("tess-player"));
    if (!bar) {
      const extra = [...this.childNodes];
      this.innerHTML = `<div class="tess-player">
        <button class="tess-icon-btn tess-player__play" type="button"><tess-icon name="play"></tess-icon></button>
        <span class="tess-player__time tess-player__cur">0:00</span>
        <input class="tess-range tess-range--sm tess-player__seek" type="range" min="0" max="0" step="any" value="0">
        <span class="tess-player__time tess-player__dur">0:00</span>
        <span class="tess-player__extra"></span></div>`;
      bar = this.firstElementChild;
      const ex = bar.querySelector(".tess-player__extra");
      ex.append(...extra);
      ex.hidden = !ex.childNodes.length || ![...ex.childNodes].some((n) => n.nodeType === 1 || n.textContent.trim());
      bar.querySelector(".tess-player__seek").setAttribute("aria-label", t("seek"));
    }
    const $ = (s) => bar.querySelector(s);
    this._b = $(".tess-player__play"); this._r = $(".tess-player__seek"); this._c = $(".tess-player__cur"); this._d = $(".tess-player__dur");
    this._b.addEventListener("click", () => this.toggle());
    this._r.addEventListener("pointerdown", () => { this._scrub = true; this._resume = this.playing; if (this.playing) this.#pause(); });
    const endScrub = () => { if (!this._scrub) return; this._scrub = false; if (this._resume) this.#play(); };
    this._r.addEventListener("pointerup", endScrub);
    this._r.addEventListener("pointercancel", endScrub);
    this._r.addEventListener("change", endScrub);
    this._r.addEventListener("input", () => this.seek(Number(this._r.value), { user: true }));
    this.addEventListener("keydown", (e) => {
      if (e.target === this._r && !["k", "K", " "].includes(e.key)) return;
      if (e.key === " " || e.key === "k" || e.key === "K") { if (e.target.closest("button") && e.target !== this._b && e.key === " ") return; e.preventDefault(); this.toggle(); }
      else if (e.key === "j" || e.key === "J") this.seek(this.time - 5, { user: true });
      else if (e.key === "l" || e.key === "L") this.seek(this.time + 5, { user: true });
    });
    this.#start();
  }
  #start() {
    if (!this._b) return;
    const id = this.getAttribute("for");
    if (id && !this._media) { const m = document.getElementById(id); if (m) this.media = m; else onReady(() => { const m2 = document.getElementById(id); if (m2 && !this._media) this.media = m2; }); }
    this.#render();
    this.#loop();
  }
  disconnectedCallback() { cancelAnimationFrame(this._raf); this._raf = 0; }
  static get observedAttributes() { return ["disabled", "precision"]; }
  attributeChangedCallback() { if (this._b) this.#render(true); }

  get media() { return this._media || null; }
  set media(m) { this._media = m || null; this.#render(true); if (this.isConnected) this.#loop(); }
  get playing() { return this._media ? !this._media.paused : this._state.playing; }
  get time() { return this._media ? Number(this._media.currentTime) || 0 : this._state.time; }
  get duration() { const d = this._media ? Number(this._media.duration) : this._state.duration; return Number.isFinite(d) && d > 0 ? d : 0; }

  // Manual mode: the app owns the clock and tells the bar what to show
  update({ time, duration, playing } = {}) {
    if (time != null) this._state.time = Number(time) || 0;
    if (duration != null) this._state.duration = Number(duration) || 0;
    if (playing != null) this._state.playing = !!playing;
    this.#render();
  }
  toggle() { this.playing ? this.#pause(true) : this.#play(true); }
  seek(time, { user = false } = {}) {
    const d = this.duration;
    const v = Math.max(0, d ? Math.min(d, time) : time);
    if (this._media) { try { this._media.currentTime = v; } catch { /* not seekable yet */ } }
    else this._state.time = v;
    if (user) this.dispatchEvent(new CustomEvent("tess-seek", { bubbles: true, detail: { time: v } }));
    this.#render(true);
  }
  #play(user) {
    if (this._media) { const r = this._media.play?.(); r?.catch?.(() => {}); } else this._state.playing = true;
    if (user) this.dispatchEvent(new CustomEvent("tess-toggle", { bubbles: true, detail: { playing: true } }));
    this.#render(true);
  }
  #pause(user) {
    if (this._media) this._media.pause?.(); else this._state.playing = false;
    if (user) this.dispatchEvent(new CustomEvent("tess-toggle", { bubbles: true, detail: { playing: false } }));
    this.#render(true);
  }
  #fmt(s) {
    const p = Math.max(0, Math.min(3, Number(this.getAttribute("precision")) || 0));
    s = Math.max(0, s || 0);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const ss = p ? sec.toFixed(p).padStart(3 + p, "0") : String(Math.floor(sec)).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
  }
  #render(force) {
    if (!this._b) return;
    const d = this.duration, tm = this.time, on = this.playing;
    const dis = this.hasAttribute("disabled") || !d;   // nothing to play until a duration is known
    const key = `${on}|${this.#fmt(tm)}|${this.#fmt(d)}|${dis}|${this._scrub ? "" : tm.toFixed(2)}`;
    if (!force && key === this._key) return;
    this._key = key;
    // Every write below happens only when it changes something, so server markup in the initial state stays as sent
    setFlag(this._b, "disabled", dis); setFlag(this._r, "disabled", dis);
    // The label follows the state; the first time, a server-rendered label (any language) is kept
    if (this._on === undefined ? on || !this._b.hasAttribute("aria-label") : on !== this._on) setAttr(this._b, "aria-label", on ? t("pause") : t("play"));
    this._on = on;
    const ic = this._b.querySelector("tess-icon");
    if (ic) setAttr(ic, "name", on ? "pause" : "play");
    if (this._r.max !== String(d)) this._r.max = String(d);
    if (!this._scrub && document.activeElement !== this._r && this._r.value !== String(tm)) this._r.value = String(tm);
    syncRange(this._r);
    setText(this._c, this.#fmt(tm));
    setText(this._d, this.#fmt(d));
    // Nothing to describe until a duration is known (the slider is disabled then)
    setAttr(this._r, "aria-valuetext", d ? `${this.#fmt(tm)} / ${this.#fmt(d)}` : null);
  }
  // One cheap frame loop while a media/controller is bound: works for <video> and for clocks that fire no events.
  #loop() {
    if (this._raf || !this._media) return;
    const tick = () => { this._raf = 0; if (!this.isConnected || !this._media) return; this.#render(); this._raf = requestAnimationFrame(tick); };
    this._raf = requestAnimationFrame(tick);
  }
}

// ─── index.js ───
// ── Register elements + public API on window.Tessera ──
const define = (name, cls) => { if (!customElements.get(name)) customElements.define(name, cls); };
define("tess-icon", TessIcon);
define("tess-sheet", TessSheet);
define("tess-segmented", TessSegmented);
define("tess-workspace", TessWorkspace);
define("tess-player", TessPlayer);
define("tess-stepper", TessStepper);
define("tess-pin", TessPin);

const Tessera = Object.freeze({
  version: VERSION,
  icon, icons: Object.keys(ICONS),
  sheet, Sheet,
  viewer, Viewer,
  dialog, alert: alert_, confirm: confirm_, prompt: prompt_, choose,
  toast, copy, theme,
  selectTab, initTabs: initAllTabs, syncRange,
  menu, contextMenu, money, initForms,
  styles: STYLES, style: styleApi,
  esc, avatar, initials, avatarColor,
  strings: STRINGS,
});
window.Tessera = Tessera;
document.documentElement.dataset.tessera = VERSION;

})();
