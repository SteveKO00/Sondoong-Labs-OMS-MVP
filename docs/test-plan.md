# Mandatory Test & UAT Gate — OMS MVP 1.0

Đã duyệt 2026-12-11 (giữ quy tắc invoice cũ: đơn sàn cũng ISSUED đến khi COMPLETED).

Chuẩn đầu ra bắt buộc. Mọi vòng test về sau phải đối chiếu danh sách này và pass 100% trước khi chuyển step, merge hoặc deploy. Không tắt, bỏ qua, nới hay sửa test để qua; đổi test = đổi spec, phải được duyệt.

Cột TT: **Pass** = có test tự động và đang pass (bằng chứng: `docs/reports/step7-verify.md`). **Chưa chạy** = chưa kiểm được ở môi trường hiện tại. Test mới phải được viết trước và fail đúng lý do rồi mới code. Lớp: L1 PGlite (`npm run verify`), L2 Postgres thật (`TEST_DATABASE_URL`), L3 trình duyệt (`npm run e2e`), L4 live.

Tổng: 73 test case tự động (62 kế thừa + 11 mới; 66 chạy ở L1, 7 chỉ chạy ở L2, L2 chạy cả 73) · 14 kịch bản UAT + kiểm tra lỗi JS chung · 12 kiểm tra Build & Live.

## Nhóm A — Đơn hàng & Invoice

| ID | Test case | Kết quả mong đợi | Lớp | TT |
|---|---|---|---|---|
| T-OST-1 | State machine đơn bán, mọi cặp trạng thái | Chỉ DRAFT→CONFIRMED, CONFIRMED→SHIPPED, SHIPPED→COMPLETED, DRAFT/CONFIRMED→CANCELLED | L1 | Pass |
| T-ORD-1 | Tạo đơn nháp sỉ nhiều dòng, nhiều UoM | `qty_base`, giá snapshot, tổng đúng; kho không đổi | L1 | Pass |
| T-ORD-2 | Đơn 0 dòng; qty 0; SKU ngừng bán; UoM không có cho SKU | Báo lỗi, không tạo gì | L1 | Pass |
| T-ORD-3 | Sửa dòng đơn DRAFT; sửa đơn CONFIRMED | DRAFT sửa được, tính lại tổng; CONFIRMED bị từ chối | L1 | Pass |
| T-ORD-4 | Đổi giá sản phẩm sau khi lên đơn | Giá trên đơn và invoice không đổi | L1 | Pass |
| T-CONF-1 | Xác nhận đơn đủ hàng | CONFIRMED; `reserved += qty_base`; on_hand, ledger không đổi; 1 invoice ISSUED đúng tổng | L1 | Pass |
| T-CONF-2 | Xác nhận SO-000006 (thiếu LNS274) | Lỗi nêu SKU, cần, khả dụng; đơn vẫn DRAFT; kho, invoice không đổi | L1 | Pass |
| T-CONF-3 | Hai dòng cùng SKU cộng lại vượt tồn | Bị từ chối | L1 | Pass |
| T-CONF-4 | Xác nhận đúng bằng khả dụng | Thành công, khả dụng 0, gắn cờ sắp hết | L1 | Pass |
| T-CONF-5 | Xác nhận 2 lần | Lần 2 lỗi; reserved tăng 1 lần; 1 invoice | L1 | Pass |
| T-SHIP-1 | Xuất kho đơn CONFIRMED | SHIPPED; on_hand, reserved cùng giảm; 1 SALE_OUT mỗi dòng, `balance_after` đúng | L1 | Pass |
| T-SHIP-2 | Xuất 2 lần; xuất đơn DRAFT | Bị từ chối; trừ kho 1 lần | L1 | Pass |
| T-COMP-1 | Hoàn tất đơn sỉ SHIPPED | COMPLETED; invoice PAID có `paid_at`; kho không đổi | L1 | Pass |
| T-CAN-1 | Huỷ đơn DRAFT | CANCELLED; kho không đổi; không có invoice | L1 | Pass |
| T-CAN-2 | Huỷ đơn CONFIRMED | Nhả reserved đúng; invoice VOID; ledger không đổi | L1 | Pass |
| T-CAN-3 | Huỷ đơn SHIPPED / COMPLETED / CANCELLED | Bị từ chối; không đổi gì | L1 | Pass |
| T-ECO-1 | Nhập đơn sàn đủ hàng | Vào thẳng CONFIRMED, có invoice, giữ hàng | L1 | Pass |
| T-ECO-2 | Nhập đơn sàn thiếu hàng | Lưu DRAFT, trả danh sách thiếu, kho không đổi | L1 | Pass |
| T-ECO-3 | Nhập trùng (platform, mã đơn sàn) | Lỗi tiếng Việt, không tạo đơn thứ 2 | L1 | Pass |
| T-ECO-5 | Huỷ đơn sàn CONFIRMED | Nhả reserved; invoice VOID; ledger không đổi | L1 | Pass |
| T-INVNO-1 | Số chứng từ và tổng tiền invoice | `INV-xxxxxx` duy nhất, 1 đơn tối đa 1 invoice; `total = SUM(line_total)` = tổng đơn | L1 | Pass |

## Nhóm B — Tồn kho, Ledger, Restock, Danh mục

| ID | Test case | Kết quả mong đợi | Lớp | TT |
|---|---|---|---|---|
| T-UOM-1 | 3 thùng (24), 4 lốc (6), 5 lẻ | 72, 24, 5 | L1 | Pass |
| T-UOM-2 | qty 0, âm, thập phân; hệ số 0 | Báo lỗi | L1 | Pass |
| T-UOM-3 | Tách 125 và 35 với thùng 24, lốc 6 | 5 thùng + 5 lẻ; 1 thùng + 1 lốc + 5 lẻ | L1 | Pass |
| T-UOM-4 | Tách rồi gộp với 9 giá trị biên | Ra đúng số ban đầu | L1 | Pass |
| T-UOM-5 | Hiển thị tiếng Việt | "5 thùng + 5 lẻ"; 0 ra "0" | L1 | Pass |
| T-INV-1 | Bất biến kho, chạy sau MỖI test tích hợp | `on_hand = SUM(ledger)`; `reserved` = tổng đơn CONFIRMED; `balance_after` cuối = on_hand | L1/L2 | Pass |
| T-PST-1 | State machine PO, mọi cặp | Chỉ DRAFT→ORDERED, ORDERED→RECEIVED, DRAFT/ORDERED→CANCELLED | L1 | Pass |
| T-PO-1 | Tạo PO nháp, đặt hàng | Kho không đổi; ORDERED có `ordered_at` | L1 | Pass |
| T-PO-2 | Nhận đủ PO-000002 | RECEIVED; `on_hand += qty × factor`; 1 RECEIPT_IN mỗi dòng | L1 | Pass |
| T-PO-3 | Nhận thiếu; 1 dòng nhận 0 | Cộng đúng số thực nhận; dòng 0 không sinh ledger | L1 | Pass |
| T-PO-4 | Nhận 2 lần; nhận PO DRAFT / CANCELLED | Bị từ chối; cộng kho 1 lần | L1 | Pass |
| T-PO-5 | Số nhận âm, thập phân; 0 toàn bộ; dòng không thuộc PO | Bị từ chối; PO vẫn ORDERED; kho không đổi | L1 | Pass |
| T-PO-6 | Huỷ PO DRAFT / ORDERED; huỷ PO RECEIVED | Huỷ được, kho không đổi; RECEIVED bị từ chối | L1 | Pass |
| T-PO-7 | Nhận vượt số đặt, có và không có xác nhận | Không tick "nhận vượt": từ chối, kho không đổi; có tick: cộng đúng số thực nhận | L1 | Pass |
| T-ADJ-1 | Điều chỉnh tăng, giảm có lý do | on_hand đổi đúng; ledger ADJUSTMENT có ghi chú | L1 | Pass |
| T-ADJ-2 | Hàng huỷ; hàng huỷ số dương | DAMAGE_OUT âm, on_hand giảm; số dương bị từ chối | L1 | Pass |
| T-ADJ-3 | Giảm làm on_hand < reserved hoặc âm; delta 0; thiếu lý do | Bị từ chối | L1 | Pass |
| T-LOW-1 | Danh sách sắp hết sau seed | Đúng LNS274, LNS_F2015; LNS_F2015 "đang về" 50 từ PO-000002 | L1 | Pass |
| T-LOW-2 | Biên `available = reorder_level` và `+1` | Bằng thì gắn cờ, lớn hơn thì không | L1 | Pass |
| T-LOW-3 | Nhận PO cho SKU đang gắn cờ | Cờ tắt | L1 | Pass |
| T-LOW-4 | PO đề xuất: mặc định, chọn tay, SKU không sắp hết | DRAFT, qty = `reorder_qty` quy thùng làm tròn lên; bỏ qua SKU đang về; SKU không sắp hết bị từ chối | L1 | Pass |
| T-CAT-1 | Tạo sản phẩm mới 3 đơn vị | Đủ UNIT/PACK/CARTON đúng hệ số, giá; tồn 0, gắn cờ; nhập tồn đầu rồi lên đơn được | L1 | Pass |
| T-CAT-2 | SKU trùng/rỗng, thùng 0, thùng không chia hết lốc, giá âm, có lốc thiếu giá lốc | Bị từ chối, không tạo gì | L1 | Pass |
| T-CAT-3 | Sửa tên, giá, ngưỡng; ngừng kinh doanh | Giá đổi, hệ số giữ; ngưỡng đổi cờ; SKU ngừng bán biến khỏi bảng chọn | L1 | Pass |
| T-CAT-4 | Parse tiền "24", "24.5", "$1,284.70", "0.07", "19.99" + 5 chuỗi sai | Đúng từng cent, không float; chuỗi sai bị từ chối | L1 | Pass |
| T-CAT-6 | Tạo / sửa khách sỉ và nhà cung cấp | Mã duy nhất, trường bắt buộc; dùng được ngay khi lên đơn / PO | L1 | Pass |
| T-LIST-1 | Danh sách đơn bán, lọc trạng thái, kênh | 7 đơn, mới nhất trước, lọc đúng | L1 | Pass |
| T-LIST-2 | Danh sách invoice, PO, sổ kho theo SKU | Đúng thứ tự và số liệu seed | L1 | Pass |
| T-EXP-1 | Xuất sổ kho CSV theo khoảng ngày | Mỗi dòng 1 biến động; tổng `qty_delta` theo SKU = chênh tồn đầu/cuối kỳ | L1 | Pass |

## Nhóm C — Edge case & chặn lỗi

| ID | Test case | Kết quả mong đợi | Lớp | TT |
|---|---|---|---|---|
| T-DB-1 | Đặt `on_hand = -1`; `reserved > on_hand` | DB từ chối | L1 | Pass |
| T-DB-2 | Trùng (platform, mã đơn sàn) | DB từ chối | L1 | Pass |
| T-DB-3 | ECOMMERCE thiếu mã đơn sàn; dòng qty 0 | DB từ chối | L1 | Pass |
| T-CAT-5 | Ngừng bán SKU khi đang có đơn CONFIRMED và đơn DRAFT chứa nó | Đơn CONFIRMED vẫn xuất được; đơn DRAFT xác nhận bị từ chối, nêu SKU | L1 | Pass |
| T-PERM-1 | Gọi server action trực tiếp với vai trò sai (Sales: xuất kho, điều chỉnh, sửa catalog; Kho: tạo đơn) | Bị từ chối phía server, không đổi dữ liệu | L1 | Pass |
| T-VAL-1 | Form data bậy (thiếu trường, chuỗi thay số, id không tồn tại, XSS trong ghi chú) | Lỗi tiếng Việt `{ error }`, không 500, ghi chú hiển thị đã escape | L1 | Pass |
| T-ARCH-1 | Quét mã nguồn | Chỉ `inventory.service.ts` và `seed.ts` ghi `stockLevels`/`stockMovements`; `domain/` không import DB/Next | L1 | Pass |
| T-CONC-1 | 2 đơn cùng lúc tranh hết tồn 1 SKU | Đúng 1 đơn xác nhận, đơn kia báo thiếu | L2 | Pass |
| T-CONC-2 | Xuất cùng 1 đơn 5 lần cùng lúc | Trừ kho 1 lần | L2 | Pass |
| T-CONC-3 | Nhận cùng 1 PO 5 lần cùng lúc | Cộng kho 1 lần | L2 | Pass |
| T-CONC-4 | 10 điều chỉnh đồng thời 1 SKU | Tồn đúng, `balance_after` nối tiếp không lệch | L2 | Pass |
| T-CONC-5 | Nhập cùng mã đơn sàn 2 lần cùng lúc | 1 đơn; request thua nhận "đã tồn tại" | L2 | Pass |
| T-CONC-6 | 6 đơn giữ 2 SKU theo thứ tự ngược | Không deadlock, cả 6 thành công | L2 | Pass |

## Nhóm D — Seed & Reset dữ liệu UAT

| ID | Test case | Kết quả mong đợi | Lớp | TT |
|---|---|---|---|---|
| T-SEED-1 | Độ phủ seed | 13 SKU; đủ 5 trạng thái đơn, 2 kênh, 3 trạng thái PO | L1 | Pass |
| T-SEED-2 | Ledger khớp tồn | `on_hand = SUM(qty_delta)` = `balance_after` dòng cuối | L1 | Pass |
| T-SEED-3 | Reserved khớp đơn | `reserved` = tổng `qty_base` đơn CONFIRMED | L1 | Pass |
| T-SEED-4 | Ledger xuất bán | Đơn SHIPPED/COMPLETED có đúng 1 SALE_OUT mỗi dòng; trạng thái khác không có | L1 | Pass |
| T-SEED-5 | Invoice | DRAFT không có; CONFIRMED/SHIPPED ISSUED; COMPLETED PAID; CANCELLED VOID; tổng khớp | L1 | Pass |
| T-SEED-6 | Tình huống demo | Đúng 2 SKU sắp hết; SO-000006 nháp vượt khả dụng | L1 | Pass |
| T-DEMO-1 | Sửa bậy dữ liệu rồi reset | 11 bảng giống hệt snapshot seed | L1 | Pass |
| T-DEMO-2 | Reset khi `DEMO_MODE` khác `true` | Bị từ chối | L1 | Pass |
| T-DEMO-3 | 2 reset đồng thời + 1 thao tác đơn chen giữa | Không lỗi, không deadlock; kết quả cuối = snapshot seed | L2 | Pass |
| T-DEMO-4 | Reset 2 lần liên tiếp; reset rồi chạy lại luồng tạo → xác nhận → xuất | Snapshot giống nhau; luồng chạy được, số chứng từ bắt đầu lại từ seed | L1 | Pass |

## Kịch bản UAT trình duyệt (L3, chạy lại ở L4 trên link live)

| ID | Kịch bản | Kết quả mong đợi | TT |
|---|---|---|---|
| U-0 | Reset về ban đầu | Tổng quan: 1 nháp, 2 chờ xuất, 2 chờ thu tiền, 2 SKU sắp hết | Pass |
| U-1 | Sales tạo đơn sỉ → xác nhận → Kho xuất → Sales hoàn tất | Trạng thái, tồn (giữ 36, trừ 36), sổ kho, hoá đơn đúng từng bước; mỗi vai trò chỉ thấy nút của mình | Pass |
| U-2 | Xác nhận SO-000006 | Cảnh báo trước; bấm báo "LNS274 cần 60, khả dụng 40"; đơn vẫn nháp | Pass |
| U-3 | Nhập đơn Walmart rồi nhập lại cùng mã | Lần 1 CONFIRMED, có hoá đơn, giữ hàng; lần 2 báo trùng | Pass |
| U-4 | Huỷ SO-000004 đã xác nhận | Có hộp hỏi lại; đơn huỷ, hoá đơn huỷ, nhả 30 lẻ | Pass |
| U-5 | Sắp hết → PO đề xuất → đặt → nhận 9/10 thùng | SKU đang về không chọn sẵn; quên NCC bị báo; nhận xong tồn 130, cờ tắt, sổ kho +90 | Pass |
| U-6 | Hàng huỷ, kiểm kê tăng theo thùng, thiếu lý do, giảm quá số giữ | Ghi đúng loại/số/lý do; 2 ca sai bị từ chối | Pass |
| U-7 | Xem và in hoá đơn | Đủ người bán, Bill to, Ship to, dòng, tổng; bản in ẩn menu; xuất PDF | Pass |
| U-8 | Reset sau toàn bộ kịch bản | Số liệu, 7 đơn, tồn về ban đầu; sản phẩm tạo thử bị xoá | Pass |
| U-9 | 9 trang ở 390px | Không tràn ngang | Pass |
| U-10 | Sales không thêm được sản phẩm; Admin tạo sản phẩm, sửa giá | SP mới tồn 0, gắn cờ; đơn cũ giữ giá | Pass |
| U-11 | Trang "Kịch bản UAT" | Đủ kịch bản; mọi link "Bắt đầu" mở được | Pass |
| U-12 | Nhận PO vượt số đặt | Không tick bị chặn kèm thông báo; tick thì nhận được | Pass |
| U-13 | Thêm khách sỉ mới rồi lên đơn cho khách đó | Khách xuất hiện trong bảng chọn, đơn tạo được | Pass |
| CHUNG | Lỗi JavaScript trong suốt phiên | 0 lỗi | Pass |

## Nhóm E — Build & Live Demo

| ID | Kiểm tra | Kết quả mong đợi | Lớp |
|---|---|---|---|
| B-1 | `npm ci` từ clone sạch | Cài xong, không sửa lockfile | CI |
| B-2 | `npm run typecheck` | 0 lỗi | L1 |
| B-3 | `npm run lint` | 0 lỗi | L1 |
| B-4 | `npm run build` | Thành công | L1 |
| B-5 | GitHub Actions trên PR | Job verify + job Postgres xanh | CI |
| B-6 | `npm audit --omit=dev` | 0 lỗi mức high/critical ở dependency production | CI |
| L-1 | Migrate + seed lên Neon | Thành công; T-SEED-1..6 pass khi chạy với `TEST_DATABASE_URL` trỏ nhánh Neon test | L4 |
| L-2 | Mở 9 trang chính trên link live | HTTP 200, không lỗi console | L4 |
| L-3 | `BASE_URL=<live> npm run e2e` | Toàn bộ U-0..U-13 + CHUNG pass | L4 |
| L-4 | Env production | `DEMO_MODE=true`, không lộ secret ra client; Reset hoạt động | L4 |
| L-5 | Neon ngủ dậy (cold start) | Trang đầu tải < 10 giây, không lỗi | L4 |
| L-6 | Báo cáo | Link live + Git điền đủ; ERD, flow, techstack, ảnh màn hình cập nhật; xuất PDF | L4 |

## Quy tắc Gate

1. Trước khi chuyển step / merge: L1 + L2 + L3 pass 100%. Trước khi nộp: thêm L4 và nhóm E pass 100%.
2. Bất kỳ test nào fail là dừng; sửa code (không sửa test) rồi chạy lại cả lớp đó.
3. Mỗi lần pass ghi bằng chứng vào `docs/reports/<step>-verify.md`: lệnh, số pass/tổng, commit hash, phần chưa kiểm.
4. Thêm hoặc đổi test case cần người dùng duyệt và cập nhật file này trước.
