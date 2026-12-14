# Nhật ký thay đổi

Theo [semver](https://semver.org/lang/vi/). Bản patch/minor vào `/v1/` ngay; bản major ra đường mới (`/v2/`) kèm hướng dẫn nâng cấp.

## 1.0.0 — 2026-12-14

Bản đầu tiên.

- **Token** (W3C DTCG): màu sáng/tối bằng `light-dark()`, cỡ chữ, khoảng cách, bo góc, bóng, chuyển động, kích thước. Mọi cặp chữ/nền đạt WCAG AA.
- **Font** Be Vietnam Pro tự host (OFL), chia theo bảng chữ (Việt/Latin) nên chỉ tải phần cần.
- **CSS nền** trong `@layer tessera.*`: trang, chữ, thẻ, danh sách nhóm, nút, ô nhập, công tắc, ô chọn, segmented, huy hiệu, chấm trạng thái, thanh đo, số liệu, biểu đồ cột nhỏ, thông báo, trạng thái trống, khung chờ, ảnh đại diện, ô chức năng, mã/phím, thanh trên, thanh tab dưới, tab viên thuốc.
- **Web Components**: `<tess-icon>` (52 icon), `<tess-sheet>` + `Tessera.sheet()` (kéo xuống để đóng, né bàn phím), `Tessera.confirm/prompt/alert/choose`, `Tessera.toast()`, `<tess-segmented>`, `data-tess-copy`, `Tessera.theme`.
- **Phát hành**: `/v1/` tự cập nhật, `/releases/<bản>/` cố định, lùi bản bằng một lệnh.
- **Kiểm tra**: tương phản token, không màu ghi cứng, so ảnh Playwright (sáng/tối × điện thoại/máy tính).
- Thí điểm: hub-billing và ops-console.
