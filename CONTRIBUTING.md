# Đóng góp cho Tessera

## Luật chơi

1. **Token là luật.** CSS trong `src/css/` không ghi cứng màu/cỡ/khoảng cách — chỉ `var(--tess-*)`. `scripts/check.mjs` chặn màu cứng. Cần giá trị mới → thêm token vào `src/tokens/tokens.json` trước.
2. **Quy tắc hai app.** Một app cần → làm trong app đó (dựng trên token). App thứ hai cần → đưa vào Tessera, tổng quát hoá API. Thành phần thuần nghiệp vụ (biểu đồ riêng, bàn cờ game) không vào lõi.
3. **Chuẩn mỗi thành phần** (không đủ = chưa xong):
   - sáng + tối (chỉ dùng token màu), chạy tốt Safari iOS, vùng chạm ≥ 44px, ô nhập ≥ 16px
   - WCAG 2.1 AA: tương phản, bàn phím, focus thấy được, `aria-*` đúng
   - chữ hiển thị qua `t()` (`src/js/util.js`) — có cả `vi` và `en`
   - demo trên catalog (`site/pages/components.html`, khối `<div class="demo">…</div><!--/demo-->`)
   - ảnh so sánh trong `tests/visual.spec.mjs` (thêm id mục vào `SECTIONS`)
   - ghi vào `CHANGELOG.md`
4. **Tiền tố.** Class `tess-<khối>__<phần>--<biến thể>`, phần tử `<tess-…>`, biến `--tess-<nhóm>-<tên>`, sự kiện `tess-…` (riêng `change` cho điều khiển).
5. **Không phá vỡ trong một major.** Đổi tên/xoá class, đổi hành vi, đổi giá trị trả về = major. Muốn bỏ: đánh dấu *deprecated* (cảnh báo `console.warn` một lần) ít nhất một bản minor, xoá ở major kèm hướng dẫn nâng cấp trong CHANGELOG.

## Phiên bản

| Loại | Khi nào | Đến app |
|---|---|---|
| patch `1.0.x` | sửa lỗi hiển thị/hành vi sai | `/v1/` ngay |
| minor `1.x.0` | thêm thành phần/token/biến thể | `/v1/` ngay |
| major `x.0.0` | phá vỡ (xem trên) | `/v2/` mới, app tự chuyển |

## Quy trình

1. Nhánh mới → sửa `src/` + demo `site/` + test.
2. `npm test` (trên máy Linux có ảnh gốc) → đổi giao diện có chủ đích thì `npm run test:update` và **xem ảnh mới** trước khi commit.
3. Tăng `version`, ghi `CHANGELOG.md`, `npm run build`, commit cả `dist/`.
4. Merge `main` → trên máy chủ `bash scripts/release.sh` → `git push --tags`.
5. Có sự cố sau phát hành → `bash scripts/release.sh rollback <bản trước>` (mọi app `/v1/` nhận lại ngay), rồi sửa.
