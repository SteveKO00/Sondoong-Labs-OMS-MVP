# Verify: Step 4 (kho và nhập hàng)

Ngày: 2026-12-08. Lệnh: `npm run verify`, kết quả xanh: 6 file test, 53 test qua (37 cũ + 16 mới); `next build` thành công.

Test được viết trước và fail vì chưa có `purchase.service` / `po-status`; sau khi code thì pass, không sửa test.

| Tiêu chí | Test | Kết quả |
|---|---|---|
| AC9 nhận PO | T-PST-1, T-PO-1..6 | Pass |
| AC10 điều chỉnh, hàng huỷ | T-ADJ-1..3 | Pass |
| AC11 cảnh báo tồn thấp, PO đề xuất | T-LOW-1..4 | Pass |
| Bất biến kho | T-INV-1 sau mỗi test | Pass |

## Quyết định nghiệp vụ bổ sung (đã ghi vào CLAUDE.md mục 4.3, 4.4)

- Số thực nhận được phép nhiều hơn số đặt.
- Nhận 0 toàn bộ bị từ chối; phải huỷ PO.
- PO đề xuất mặc định bỏ qua SKU đã có hàng đang về.
- PO đề xuất cần chọn nhà cung cấp vì sản phẩm chưa gắn nhà cung cấp mặc định.

## Chưa kiểm

- Như Step 3: chưa chạy trên Postgres thật, chưa kiểm 2 kết nối đồng thời.
- Service chưa nối vào UI (Step 5).
