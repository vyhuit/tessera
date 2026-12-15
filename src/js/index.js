// ── Register elements + public API on window.Tessera ──
const define = (name, cls) => { if (!customElements.get(name)) customElements.define(name, cls); };
define("tess-icon", TessIcon);
define("tess-sheet", TessSheet);
define("tess-segmented", TessSegmented);

const Tessera = Object.freeze({
  version: VERSION,
  icon, icons: Object.keys(ICONS),
  sheet, Sheet,
  viewer, Viewer,
  dialog, alert: alert_, confirm: confirm_, prompt: prompt_, choose,
  toast, copy, theme,
  esc, avatar, initials, avatarColor,
  strings: STRINGS,
});
window.Tessera = Tessera;
document.documentElement.dataset.tessera = VERSION;
