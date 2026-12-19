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
