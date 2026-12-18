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
