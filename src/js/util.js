// ── Shared helpers + UI strings ──
// Language follows <html lang>: "vi…" → Vietnamese, anything else → English (the default).
// Override a string: Tessera.strings.en.close = "…".
const STRINGS = {
  vi: { close: "Đóng", cancel: "Huỷ", ok: "Đồng ý", done: "Xong", copied: "Đã copy", copyFail: "Không copy được", required: "Không được để trống", prev: "Trước", next: "Sau", image: "Ảnh" },
  en: { close: "Close", cancel: "Cancel", ok: "OK", done: "Done", copied: "Copied", copyFail: "Couldn't copy", required: "Required", prev: "Previous", next: "Next", image: "Image" },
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
