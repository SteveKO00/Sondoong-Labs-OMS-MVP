# Backlog (ngoài phạm vi task hiện tại)

- `npm audit` báo lỗi mức moderate từ `drizzle-kit` (devDependency, qua esbuild); không vào bundle production. `npm audit --omit=dev` sạch (2026-12-11).
- Ngày trong seed cố định từ 2026-12-01; nếu demo muộn hơn nhiều thì đổi mốc trong `seed-data.ts`.
- Trang chi tiết đơn: khi có lỗi, thông báo nằm dưới nút làm hàng nút bị lệch.
- REPORT.pdf và vài ảnh màn hình của bản trước không mang sang được (file nhị phân); ảnh UAT đã sinh lại bằng `npm run e2e`, PDF xuất lại sau khi có link live.
