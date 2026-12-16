// Tessera catalog — site-only behavior (color mode, code copy, table of contents, theme playground, adoption).
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ── Color mode: auto → light → dark ──
  const order = ["auto", "light", "dark"];
  const label = { auto: "System", light: "Light", dark: "Dark" };
  const iconOf = { auto: "sparkle", light: "sun", dark: "moon" };
  function syncThemeBtn() {
    const b = $("#theme-btn");
    if (!b) return;
    const m = Tessera.theme.get();
    b.querySelector("tess-icon").setAttribute("name", iconOf[m]);
    b.setAttribute("aria-label", `Color mode: ${label[m]}. Click to change`);
    b.title = `Color mode: ${label[m]}`;
  }
  $("#theme-btn")?.addEventListener("click", () => {
    const next = order[(order.indexOf(Tessera.theme.get()) + 1) % order.length];
    Tessera.theme.set(next);
    syncThemeBtn();
    Tessera.toast(`Color mode: ${label[next]}`, { icon: iconOf[next] });
  });
  syncThemeBtn();

  // ── Install method switch (home page) ──
  $("#inst")?.addEventListener("change", (e) => { for (const el of $$("[data-inst]")) el.hidden = el.dataset.inst !== e.detail.value; });

  // ── Copy code blocks ──
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".copy-btn");
    if (!b) return;
    const pre = b.parentElement.querySelector("pre");
    Tessera.copy(pre.innerText, "code");
  });

  // ── Table of contents: highlight the section in view ──
  const links = $$(".toc a, .toc-chips a");
  if (links.length) {
    const map = new Map();
    for (const a of links) { const id = a.getAttribute("href").slice(1); (map.get(id) || map.set(id, []).get(id)).push(a); }
    // Only ever scroll the chip strip sideways. Never call scrollIntoView here: it also scrolls the
    // page, which cancels the user's momentum scroll on mobile (the page "stops dead" mid-swipe).
    let current = "";
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting && e.target.id !== current) {
        current = e.target.id;
        for (const a of links) a.classList.toggle("is-on", a.getAttribute("href") === `#${current}`);
        const chip = (map.get(current) || []).find((a) => a.closest(".toc-chips"));
        const bar = chip?.parentElement;
        if (bar && bar.scrollWidth > bar.clientWidth) {
          const c = chip.getBoundingClientRect(), b = bar.getBoundingClientRect();
          bar.scrollTo({ left: bar.scrollLeft + (c.left - b.left) - (b.width - c.width) / 2, behavior: "smooth" });
        }
      }
    }, { rootMargin: "-30% 0px -60% 0px" });
    for (const id of map.keys()) { const s = document.getElementById(id); if (s) io.observe(s); }
  }

  // ── Theme playground (/themes) ──
  const play = $("#play");
  if (play) {
    const preview = $("#play-preview");
    const L = $("#acc-light"), D = $("#acc-dark"), out = $("#play-css");
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const lum = (rgb) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = rgb.map(f); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    // text on accent: white if contrast is enough, otherwise near-black
    const inkOn = (h) => (ratio(hex(h), [255, 255, 255]) >= 3.2 ? "#ffffff" : "#111111");
    function apply() {
      const l = L.value, d = D.value, li = inkOn(l), di = inkOn(d);
      for (const el of [preview]) {
        el.style.setProperty("--tess-color-accent", `light-dark(${l}, ${d})`);
        el.style.setProperty("--tess-color-accent-ink", `light-dark(${li}, ${di})`);
      }
      $("#acc-light-v").textContent = l; $("#acc-dark-v").textContent = d;
      const cl = ratio(hex(l), [255, 255, 255]), cd = ratio(hex(d), [23, 23, 26]);
      const tag = (r) => `<span class="contrast" style="color:var(--tess-color-${r >= 4.5 ? "ok" : r >= 3 ? "warn" : "bad"})">${r.toFixed(1)}:1 ${r >= 4.5 ? "passes AA" : r >= 3 ? "large text only" : "fails"}</span>`;
      $("#acc-light-c").innerHTML = tag(cl); $("#acc-dark-c").innerHTML = tag(cd);
      out.textContent = `/* App theme — place AFTER tessera.css */\n:root {\n  --tess-color-accent: light-dark(${l}, ${d});\n  --tess-color-accent-ink: light-dark(${li}, ${di});\n}`;
    }
    $$(".preset").forEach((p) => p.addEventListener("click", () => {
      L.value = p.dataset.l; D.value = p.dataset.d;
      $$(".preset").forEach((x) => x.setAttribute("aria-pressed", String(x === p)));
      apply();
    }));
    L.addEventListener("input", apply); D.addEventListener("input", apply);
    $("#play-mode")?.addEventListener("change", (e) => {
      preview.classList.toggle("tess-dark", e.detail.value === "dark");
      preview.classList.toggle("tess-light", e.detail.value === "light");
    });
    apply();
  }

  // ── Adoption dashboard (/adoption) ──
  const adopt = $("#adoption");
  if (adopt) {
    fetch("/adoption/data.json", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
      const esc = Tessera.esc;
      $("#adopt-meta").textContent = `Scanned ${new Date(d.generated_at * 1000).toLocaleString("en-US")} · latest release ${d.latest}`;
      $("#adopt-stats").innerHTML = [
        ["Apps using Tessera", `${d.apps.filter((a) => a.uses).length}/${d.apps.length}`],
        ["Auto-updating via /v1/", d.apps.filter((a) => a.channel === "v1").length],
        ["Hardcoded colors left", d.apps.reduce((s, a) => s + (a.hardcoded || 0), 0)],
      ].map(([k, v]) => `<div class="tess-stat"><div class="tess-stat__label">${k}</div><div class="tess-stat__value">${esc(v)}</div></div>`).join("");
      adopt.innerHTML = d.apps.map((a) => {
        const tone = !a.uses ? "neutral" : a.channel === "v1" ? "ok" : "warn";
        const comps = (a.components || []).map((c) => `<span class="tess-badge tess-badge--neutral">${esc(c)}</span>`).join(" ");
        return `<article class="tess-card"><div class="tess-card__head"><div><div class="tess-card__title">${esc(a.name)}</div><div class="tess-caption">${esc(a.stack || "")}</div></div>
          <span class="tess-badge tess-badge--${tone}">${a.uses ? (a.channel === "v1" ? "v1 · auto-update" : `pinned ${esc(a.version || "?")}`) : "not using"}</span></div>
          <div class="tess-card__body tess-stack tess-stack--tight">
            <div class="tess-spread tess-small"><span>tess- classes in use</span><b class="tess-num">${a.classes ?? 0}</b></div>
            <div class="tess-spread tess-small"><span>Hardcoded colors (outside tokens)</span><b class="tess-num">${a.hardcoded ?? "–"}</b></div>
            <div class="tess-meter tess-meter--${a.hardcoded > 20 ? "warn" : "ok"}" style="--value:${a.score ?? 0}%" title="Migration ${a.score ?? 0}%"></div>
            ${comps ? `<div class="tess-cluster">${comps}</div>` : ""}</div></article>`;
      }).join("");
    }).catch(() => {
      adopt.innerHTML = `<div class="tess-empty"><div class="tess-empty__icon"><tess-icon name="lock"></tess-icon></div><div class="tess-empty__title">Could not load the data</div><div class="tess-empty__text">This page is for hub admins only, and the data is generated on the server every hour.</div></div>`;
    });
  }
}

// ── Layouts gallery (/layouts) ──
{
  const lays = document.getElementById("lays");
  if (lays) {
    let style = "modern", device = "desktop", cat = "all";
    const theme = () => (Tessera.theme.isDark() ? "dark" : "light");
    const url = (slug) => `/layouts/${slug}/?style=${style}&theme=${theme()}`;
    const fit = (frame) => { const f = frame.querySelector("iframe"); f.style.transform = `scale(${frame.clientWidth / (device === "phone" ? 390 : 1280)})`; };
    const ro = new ResizeObserver((es) => es.forEach((e) => fit(e.target)));
    for (const fr of lays.querySelectorAll(".lay__frame")) ro.observe(fr);
    const refresh = () => {
      lays.classList.toggle("is-phone", device === "phone");
      for (const card of lays.querySelectorAll(".lay")) {
        card.hidden = cat !== "all" && card.dataset.cat !== cat;
        const f = card.querySelector("iframe"), u = url(card.dataset.slug);
        if (f.getAttribute("src") !== u) f.setAttribute("src", u);
        card.querySelector("[data-open]").href = u;
        fit(card.querySelector(".lay__frame"));
      }
      for (const b of document.querySelectorAll("[data-style-pick]")) b.setAttribute("aria-pressed", String(b.dataset.stylePick === style));
    };
    document.addEventListener("click", (e) => {
      const pick = e.target.closest("[data-style-pick]"), tryS = e.target.closest("[data-try-style]"), c = e.target.closest("#lay-cat .tess-chip");
      const copyB = e.target.closest("[data-copy-layout]");
      if (pick) { style = pick.dataset.stylePick; refresh(); Tessera.toast(`Style: ${pick.querySelector(".style-card__name").textContent}`); }
      if (tryS) { style = tryS.dataset.tryStyle; refresh(); }
      if (c) { cat = c.dataset.cat; for (const x of document.querySelectorAll("#lay-cat .tess-chip")) x.setAttribute("aria-pressed", String(x === c)); refresh(); }
      if (copyB) fetch(`/layouts/${copyB.dataset.copyLayout}/`).then((r) => r.text()).then((h) => Tessera.copy(h.replace(/<!-- Catalog preview only[\s\S]*?<\/script>\n/, "").replace(/"\/(v1|assets)\//g, `"${location.origin}/$1/`).replace("<html lang=\"en\">", style === "modern" ? "<html lang=\"en\">" : `<html lang="en" data-tess-style="${style}">`), "layout HTML"));
    });
    document.getElementById("lay-device").addEventListener("change", (e) => { device = e.detail.value; refresh(); });
    document.documentElement.addEventListener("tess-theme", () => refresh());
    refresh();
  }
}
