// ── Tiện ích dùng chung + chữ song ngữ ──
// Ngôn ngữ lấy từ <html lang>: "en…" → tiếng Anh, còn lại tiếng Việt. Ghi đè: Tessera.strings.vi.close = "…".
const STRINGS = {
  vi: { close: "Đóng", cancel: "Huỷ", ok: "Đồng ý", done: "Xong", copied: "Đã copy", copyFail: "Không copy được", required: "Không được để trống" },
  en: { close: "Close", cancel: "Cancel", ok: "OK", done: "Done", copied: "Copied", copyFail: "Couldn't copy", required: "Required" },
};
const t = (k) => {
  const lang = (document.documentElement.lang || "vi").toLowerCase().startsWith("en") ? "en" : "vi";
  return STRINGS[lang][k] ?? STRINGS.vi[k] ?? k;
};

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Nội dung: Node → giữ nguyên; chuỗi → HTML (app tự escape dữ liệu người dùng bằng Tessera.esc).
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

// Khoá cuộn trang khi có lớp phủ (đếm lồng nhau)
const scrollLock = {
  n: 0,
  on() { if (this.n++ === 0) document.documentElement.classList.add("tess-locked"); },
  off() { this.n = Math.max(0, this.n - 1); if (!this.n) document.documentElement.classList.remove("tess-locked"); },
};

// Bàn phím ảo (iOS): bám visualViewport để sheet không bị bàn phím che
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

// Ảnh đại diện chữ cái: màu ổn định theo seed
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
