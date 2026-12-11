# Verify: Step 2 (scaffold + schema + seed)

Ngày: 2026-12-08. Lệnh: `npm run verify` (typecheck, lint, test, build), kết quả xanh: 2 file test, 16 test qua; `next build` thành công.

| Tiêu chí | Bằng chứng |
|---|---|
| AC1 seed đủ luồng và đúng bất biến | `tests/seed.test.ts`: đủ 5 trạng thái đơn bán, 2 kênh, 3 trạng thái PO; `on_hand = SUM(ledger)` = số dư dòng cuối; `reserved` = tổng đơn CONFIRMED; mỗi đơn đã xuất có đúng 1 SALE_OUT cho mỗi dòng; invoice khớp trạng thái và tổng tiền |
| AC2 reset | Sửa bậy tồn kho rồi reset, so sánh toàn bộ 9 bảng giống hệt trước đó; reset bị từ chối khi `DEMO_MODE` khác `true` |
| AC3 ràng buộc DB | Test chặn âm kho, giữ quá tồn, trùng (platform, mã đơn sàn), đơn sàn thiếu mã, số lượng 0 |
| AC4 UoM | `src/domain/uom.test.ts`: quy đổi, từ chối số không hợp lệ, tách rồi gộp lại ra đúng số ban đầu |

## Chưa kiểm

- Test chạy trên PGlite (Postgres in-memory) với migration thật trong `drizzle/`, chưa chạy trên Neon.
- Trang tồn kho và nút Reset mới qua typecheck và build, chưa mở trên trình duyệt với database thật.
