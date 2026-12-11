# Plan: OMS MVP 1.0

Trạng thái: plan đã duyệt (Cổng B) ngày 2026-12-08. Step 2–5 xong; Step 6 còn phần deploy.

| Step | Nội dung | Tiêu chí | Trạng thái |
|---|---|---|---|
| 2 | Scaffold, schema + migration, seed, reset demo, domain UoM/money/stock, trang tồn kho tối thiểu | AC1–AC4 | Xong |
| 3 | Bán hàng: `domain/order-status.ts`, hàm ghi trong `inventory.service`, `order.service`, `invoice.service` (tạo/sửa nháp, xác nhận, xuất, hoàn tất, huỷ, nhập đơn sàn). Test trước trên PGlite | AC5–AC8 | Xong |
| 4 | Kho & nhập hàng: `domain/po-status.ts`, `purchase.service` (tạo, đặt, nhận, huỷ, PO đề xuất), điều chỉnh / hàng huỷ, danh sách sắp hết + cột "đang về" | AC9–AC11 | Xong |
| 5 | UI: shadcn/ui, sidebar, chuyển vai trò, các trang đơn bán, invoice (in), tồn kho + ledger, đơn nhập, sản phẩm, dashboard | AC12 | Xong |
| 7 | Dựng lại repo, UAT Gate mới (11 test), khoá Reset, hỏi lại, nhận vượt, khách / NCC, xuất sổ kho CSV, CI | Gate L1–L3 | Xong (2026-12-11) |
| 6 | Trang kịch bản UAT (xong), báo cáo `docs/REPORT.md` + PDF (xong, còn điền link), deploy Vercel + Neon (chờ tài khoản của bạn), chạy lại e2e trên link live. Nếu còn giờ: xuất ledger Excel, dán CSV đơn sàn | — | Đang làm |

Thay đổi so với plan ban đầu ở Step 5: không dùng shadcn/ui (tự viết component Tailwind, bớt phụ thuộc); thêm devDependency `embedded-postgres` và `puppeteer-core` để chạy thử không cần Neon; thêm `catalog.service` (tạo/sửa sản phẩm). Không thêm gì khác nếu chưa ghi vào đây.
