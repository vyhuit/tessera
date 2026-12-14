# Tessera

**Design system dùng chung**: design token, CSS nền và Web Components chạy được trong mọi framework (Svelte, React, HTML thuần). Mỗi app giữ bản sắc riêng; Tessera cập nhật một chỗ, mọi app đẹp lên.

**Catalog sống:** https://tessera.trustedhub.qzz.io — demo mọi thành phần, bảng token, mẫu UX, thử bản sắc app.

> *Tessera* là viên đá nhỏ ghép thành tranh khảm: mỗi app một viên, ghép thành một bức tranh.

## Dùng ngay

```html
<link rel="stylesheet" href="https://tessera.trustedhub.qzz.io/v1/tessera.css">
<script src="https://tessera.trustedhub.qzz.io/v1/tessera.js" defer></script>
```

`/v1/` luôn là bản 1.x mới nhất (tự cập nhật, không phá vỡ). Ghim một bản: `/releases/1.0.0/`. Hoặc qua jsDelivr: `https://cdn.jsdelivr.net/gh/vyhuit/tessera@1/dist/tessera.css`.

```js
// npm i github:vyhuit/tessera#v1.0.0
import "@vyhuit/tessera/tessera.css";
import "@vyhuit/tessera"; // <tess-*> + window.Tessera
```

```html
<button class="tess-btn">Lưu</button>
<ul class="tess-list"><li><a class="tess-item tess-item--nav" href="/u/1">…</a></li></ul>
<script>
  if (await Tessera.confirm({ title: "Xoá?", tone: "danger", confirmLabel: "Xoá" })) Tessera.toast("Đã xoá", { tone: "ok" });
</script>
```

Bản sắc riêng — chỉ ghi đè token, đặt sau `tessera.css`:

```css
:root { --tess-color-accent: light-dark(#4d7c0f, #c8f169); --tess-color-accent-ink: light-dark(#fff, #10140b); }
```

## Có gì

| Tầng | Nội dung |
|---|---|
| **Token** (`src/tokens/tokens.json`, chuẩn W3C DTCG) | màu sáng/tối (`light-dark()`), chữ (Be Vietnam Pro, OFL), khoảng cách, bo góc, bóng, chuyển động |
| **CSS nền** (`@layer tessera.*` — CSS app luôn thắng) | trang, chữ, thẻ, danh sách nhóm, nút, ô nhập, công tắc, ô chọn, segmented, huy hiệu, thanh đo, số liệu, biểu đồ cột, thông báo, trống/khung chờ, avatar, ô chức năng, thanh trên, thanh tab |
| **Web Components** (`window.Tessera`) | `<tess-icon>` · `<tess-sheet>`/`Tessera.sheet()` · `Tessera.confirm/prompt/alert/choose` · `Tessera.toast()` · `<tess-segmented>` · `data-tess-copy` · `Tessera.theme` |

~10 KB gzip CSS + ~10 KB gzip JS, không phụ thuộc thư viện nào.

## Phát triển

```bash
npm install --include=dev     # (--include=dev: máy có NODE_ENV=production)
npm run dev                   # build + catalog ở http://127.0.0.1:4173
npm run check                 # tương phản WCAG AA, không màu cứng, dist khớp nguồn
npm test                      # + so ảnh Playwright (sáng/tối × điện thoại/máy tính) + test hành vi
npm run test:update           # đổi giao diện có chủ đích → chụp lại ảnh gốc
```

Cấu trúc: `src/` (token, CSS, JS) → `scripts/build.mjs` → `dist/` (commit, để cài qua git/jsDelivr). `site/` → `scripts/build-site.mjs` → `build/site/` (catalog; mã nguồn hiển thị sinh từ chính demo).

## Phát hành

```bash
# 1. tăng "version" trong package.json + ghi CHANGELOG.md; build; commit cả dist/
# 2. trên máy chủ:
bash scripts/release.sh              # build → check → so ảnh → www/releases/<bản> → /v<major>/ → smoke → tag
bash scripts/release.sh status
bash scripts/release.sh rollback 1.0.0
```

Máy chủ: `deploy/` (nginx tĩnh, CORS cho `/v*/` + `/releases/`, cache `/v1/` 5 phút, `/releases/` bất biến). Quy tắc phiên bản & đóng góp: [CONTRIBUTING.md](CONTRIBUTING.md).

## Giấy phép

[MIT](LICENSE) — dùng thoải mái. Font Be Vietnam Pro theo SIL OFL 1.1.
