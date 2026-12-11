# Verify: Step 5 (giao diện, chạy thử không cần Neon)

Ngày: 2026-12-08. Môi trường chạy thử: bản build production (`next build` + `next start`), PostgreSQL thật chạy cục bộ qua `embedded-postgres`, headless Chrome 158.

| Lớp kiểm tra | Lệnh | Kết quả |
|---|---|---|
| Typecheck, lint, test PGlite, build | `npm run verify` | Xanh: 59 test pass, 6 test đồng thời bỏ qua có chủ đích |
| Test trên Postgres thật | `TEST_DATABASE_URL=... npm test` | 65/65 pass, gồm 6 test đồng thời |
| UAT trên trình duyệt | `npm run e2e` | 84/84 kiểm tra pass, không có lỗi JavaScript |

Chi tiết từng kiểm tra UAT: `docs/reports/uat/results.json`. Ảnh chụp: `docs/reports/uat/*.png`. Hoá đơn in mẫu: `docs/reports/uat/u7-invoice.pdf`.

## Lỗi tìm thấy khi chạy thử và đã sửa

- Bảng nhập dòng hàng trên điện thoại: cột sản phẩm bị ép gần bằng 0. Đã đặt chiều rộng tối thiểu, bảng cuộn ngang.
- Hai request nhập cùng mã đơn sàn chạy đồng thời: request thua nhận lỗi DB thô. Đã đổi thành thông báo "đã tồn tại" (T-CONC-5).

Lần chạy e2e đầu có 4 kiểm tra fail do chính kịch bản (hàm gõ đè ô nhập không xoá giá trị cũ; một con số mong đợi tính sai), không phải lỗi app. Đã sửa kịch bản và chạy lại toàn bộ.

## Kiểm chứng rằng test đồng thời bắt được lỗi

Gỡ thử khoá dòng `FOR UPDATE` trong `inventory.service`: T-CONC-4 (ledger lệch) và T-CONC-6 fail. Khôi phục khoá: pass lại.

## Chưa kiểm

- Bản deploy trên Vercel + Neon.
- Trình duyệt khác ngoài Chrome; thao tác bằng tay trên điện thoại thật (mới kiểm tràn ngang ở 390px).

## Bổ sung Step 6 (cùng ngày)

Thêm trang `/uat` và kịch bản U-11. Chạy lại cả ba lớp: `npm run verify` xanh (59 test), 65/65 trên Postgres thật, e2e 94/94.
