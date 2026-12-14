// Trang catalog Tessera — hành vi riêng của site (chế độ màu, copy mã, mục lục, sân chơi bản sắc).
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ── Chế độ màu: tự động → sáng → tối ──
  const order = ["auto", "light", "dark"];
  const label = { auto: "Theo máy", light: "Sáng", dark: "Tối" };
  const iconOf = { auto: "sparkle", light: "sun", dark: "moon" };
  function syncThemeBtn() {
    const b = $("#theme-btn");
    if (!b) return;
    const m = Tessera.theme.get();
    b.querySelector("tess-icon").setAttribute("name", iconOf[m]);
    b.setAttribute("aria-label", `Chế độ màu: ${label[m]}. Bấm để đổi`);
    b.title = `Chế độ màu: ${label[m]}`;
  }
  $("#theme-btn")?.addEventListener("click", () => {
    const next = order[(order.indexOf(Tessera.theme.get()) + 1) % order.length];
    Tessera.theme.set(next);
    syncThemeBtn();
    Tessera.toast(`Chế độ màu: ${label[next]}`, { icon: iconOf[next] });
  });
  syncThemeBtn();

  // ── Chọn cách cài (trang chủ) ──
  $("#inst")?.addEventListener("change", (e) => { for (const el of $$("[data-inst]")) el.hidden = el.dataset.inst !== e.detail.value; });

  // ── Copy khối mã ──
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".copy-btn");
    if (!b) return;
    const pre = b.parentElement.querySelector("pre");
    Tessera.copy(pre.innerText, "mã nguồn");
  });

  // ── Mục lục: đánh dấu mục đang xem ──
  const links = $$(".toc a, .toc-chips a");
  if (links.length) {
    const map = new Map();
    for (const a of links) { const id = a.getAttribute("href").slice(1); (map.get(id) || map.set(id, []).get(id)).push(a); }
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) {
        for (const a of links) a.classList.toggle("is-on", a.getAttribute("href") === `#${e.target.id}`);
        const chip = (map.get(e.target.id) || []).find((a) => a.closest(".toc-chips"));
        chip?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
      }
    }, { rootMargin: "-30% 0px -60% 0px" });
    for (const id of map.keys()) { const s = document.getElementById(id); if (s) io.observe(s); }
  }

  // ── Sân chơi bản sắc (trang /themes) ──
  const play = $("#play");
  if (play) {
    const preview = $("#play-preview");
    const L = $("#acc-light"), D = $("#acc-dark"), out = $("#play-css");
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const lum = (rgb) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = rgb.map(f); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    // chữ trên nền accent: trắng nếu đủ tương phản, không thì gần đen
    const inkOn = (h) => (ratio(hex(h), [255, 255, 255]) >= 3.2 ? "#ffffff" : "#111111");
    function apply() {
      const l = L.value, d = D.value, li = inkOn(l), di = inkOn(d);
      for (const el of [preview]) {
        el.style.setProperty("--tess-color-accent", `light-dark(${l}, ${d})`);
        el.style.setProperty("--tess-color-accent-ink", `light-dark(${li}, ${di})`);
      }
      $("#acc-light-v").textContent = l; $("#acc-dark-v").textContent = d;
      const cl = ratio(hex(l), [255, 255, 255]), cd = ratio(hex(d), [23, 23, 26]);
      const tag = (r) => `<span class="contrast" style="color:var(--tess-color-${r >= 4.5 ? "ok" : r >= 3 ? "warn" : "bad"})">${r.toFixed(1)}:1 ${r >= 4.5 ? "đạt AA" : r >= 3 ? "chỉ đạt chữ lớn" : "không đạt"}</span>`;
      $("#acc-light-c").innerHTML = tag(cl); $("#acc-dark-c").innerHTML = tag(cd);
      out.textContent = `/* Bản sắc app — đặt SAU tessera.css */\n:root {\n  --tess-color-accent: light-dark(${l}, ${d});\n  --tess-color-accent-ink: light-dark(${li}, ${di});\n}`;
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

  // ── Bảng theo dõi (trang /adoption) ──
  const adopt = $("#adoption");
  if (adopt) {
    fetch("/adoption/data.json", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
      const esc = Tessera.esc;
      $("#adopt-meta").textContent = `Quét lúc ${new Date(d.generated_at * 1000).toLocaleString("vi-VN")} · bản mới nhất ${d.latest}`;
      $("#adopt-stats").innerHTML = [
        ["Ứng dụng dùng Tessera", `${d.apps.filter((a) => a.uses).length}/${d.apps.length}`],
        ["Tự cập nhật theo /v1/", d.apps.filter((a) => a.channel === "v1").length],
        ["Màu cứng còn lại", d.apps.reduce((s, a) => s + (a.hardcoded || 0), 0)],
      ].map(([k, v]) => `<div class="tess-stat"><div class="tess-stat__label">${k}</div><div class="tess-stat__value">${esc(v)}</div></div>`).join("");
      adopt.innerHTML = d.apps.map((a) => {
        const tone = !a.uses ? "neutral" : a.channel === "v1" ? "ok" : "warn";
        const comps = (a.components || []).map((c) => `<span class="tess-badge tess-badge--neutral">${esc(c)}</span>`).join(" ");
        return `<article class="tess-card"><div class="tess-card__head"><div><div class="tess-card__title">${esc(a.name)}</div><div class="tess-caption">${esc(a.stack || "")}</div></div>
          <span class="tess-badge tess-badge--${tone}">${a.uses ? (a.channel === "v1" ? "v1 · tự cập nhật" : `ghim ${esc(a.version || "?")}`) : "chưa dùng"}</span></div>
          <div class="tess-card__body tess-stack tess-stack--tight">
            <div class="tess-spread tess-small"><span>Lớp tess- đang dùng</span><b class="tess-num">${a.classes ?? 0}</b></div>
            <div class="tess-spread tess-small"><span>Màu cứng (ngoài token)</span><b class="tess-num">${a.hardcoded ?? "–"}</b></div>
            <div class="tess-meter tess-meter--${a.hardcoded > 20 ? "warn" : "ok"}" style="--value:${a.score ?? 0}%" title="Mức chuyển đổi ${a.score ?? 0}%"></div>
            ${comps ? `<div class="tess-cluster">${comps}</div>` : ""}</div></article>`;
      }).join("");
    }).catch(() => {
      adopt.innerHTML = `<div class="tess-empty"><div class="tess-empty__icon"><tess-icon name="lock"></tess-icon></div><div class="tess-empty__title">Không đọc được dữ liệu</div><div class="tess-empty__text">Trang này chỉ dành cho quản trị hub, và dữ liệu sinh trên máy chủ mỗi giờ.</div></div>`;
    });
  }
}
