# Verify: Step 3 (service bán hàng)

Ngày: 2026-12-08. Lệnh: `npm run verify`, kết quả xanh: 4 file test, 37 test qua (16 của Step 2 + 21 mới); `next build` thành công.

Test được viết trước và fail vì chưa có `order.service` / `order-status`; sau khi code thì pass, không sửa test.

| Tiêu chí | Test | Kết quả |
|---|---|---|
| AC5 xác nhận đơn | T-ORD-1..4, T-CONF-1..4 | Pass |
| AC6 xuất kho, chống trừ trùng | T-CONF-5, T-SHIP-1..2, T-COMP-1 | Pass |
| AC7 huỷ đơn | T-CAN-1..3 | Pass |
| AC8 đơn sàn | T-ECO-1..3 | Pass |
| Bất biến kho | T-INV-1 sau mỗi test | Pass |
| State machine | T-OST-1 | Pass |

## Thay đổi ngoài phần code mới

- `seed.ts`: giá lẻ và giá lốc tính bằng số nguyên thay cho số thực (giá lốc LNS217 trước đó ra 661 cent thay vì 660 do sai số float). Test seed vẫn pass.

## Chưa kiểm

- PGlite chỉ có 1 kết nối, nên khoá dòng `FOR UPDATE` khi 2 người thao tác cùng lúc chưa được kiểm trên Postgres thật. Chống bấm 2 lần tuần tự đã có test.
- Service chưa nối vào UI (Step 5).
