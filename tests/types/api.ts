// Compile-only: every public API is callable with the documented shapes (scripts/check.mjs runs tsc on this).
export async function usesEveryApi(anchor: HTMLButtonElement, input: HTMLInputElement) {
  const v: string = Tessera.version;
  const svg: string = Tessera.icon("plus", 'class="x"');
  const names: string[] = window.Tessera.icons;
  const sh = Tessera.sheet({ title: "Edit", content: "<p>x</p>", busy: true, actions: [
    { label: "Save", busy: true, onClick: async (s) => { s.setError(null); return { keepOpen: true as const }; } },
    { label: "Delete", tone: "danger", onClick: () => false },
  ] });
  sh.setTitle("t").setContent(document.createElement("div")).setFooter(null).setError("bad");
  await sh.close("done");
  const cls = new Tessera.Sheet({ keep: true }).open();
  cls.busy satisfies boolean;
  const vw = Tessera.viewer({ items: ["/a.png", { src: "/b.png", alt: "B" }], side: (it) => it.src });
  vw.next().prev().go(0).zoomTo(2);
  new Tessera.Viewer().open();
  await Tessera.dialog({ title: "x", actions: [{ label: "OK", value: 1, submit: true }] });
  const a: boolean | null = await Tessera.alert("Saved");
  const ok: boolean = await Tessera.confirm({ title: "Delete?", tone: "danger", onConfirm: async () => undefined });
  const text: string | null = await Tessera.prompt({ title: "Name", validate: (s) => (s ? "" : "Required"), onConfirm: async (s: string) => s.length > 2 || false });
  const pick: "a" | "b" | null = await Tessera.choose({ options: [{ label: "A", value: "a" as const }, { label: "B", value: "b" as const }] });
  Tessera.toast("Hi", { tone: "ok" }).dismiss();
  const copied: boolean = await Tessera.copy("x", "label");
  Tessera.theme.set("dark", { persist: false }); Tessera.theme.isDark();
  Tessera.selectTab(anchor, { focus: true }); Tessera.initTabs(); Tessera.syncRange(input);
  const ctl = new AbortController();
  const m = Tessera.menu<string>(anchor, [{ label: "Rename", value: "rename", icon: "edit" }, "-", { heading: "More" }], { align: "end", signal: ctl.signal });
  m.close(); const chosen: string | null = await m;
  const detach = Tessera.contextMenu(anchor, (e) => [{ label: String(e.type) }], { signal: ctl.signal, onSelect: (val) => val });
  detach.close(); detach();
  const money = Tessera.money(input, { signed: true }); money.set(5); const n: number | null = money.value; money.destroy();
  Tessera.initForms(document);
  const styles: string[] = Tessera.styles; Tessera.style.set("bold"); Tessera.style.get();
  const html: string = Tessera.esc("<b>") + Tessera.avatar("An", { size: "sm" }) + Tessera.initials("A B") + Tessera.avatarColor("x");
  Tessera.strings.en.close = "Close";
  const icon: TessIconElement = document.createElement("tess-icon");
  const st = document.querySelector("tess-stepper"); st?.step(1);
  const pin = document.createElement("tess-pin"); pin.error().clear();
  const p = document.createElement("tess-player"); p.update({ time: 1 }); p.media = { paused: true, play() {}, pause() {}, currentTime: 0, duration: 1 };
  return [v, svg, names, a, ok, text, pick, copied, chosen, n, styles, html, icon];
}
