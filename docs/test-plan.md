# Test plan: OMS MVP 1.0

Đây là chuẩn đầu ra của dự án. Mỗi lần báo xong một step, `npm run verify` phải xanh và **toàn bộ** test case ở trạng thái "Pass" trong file này phải vẫn pass (không được tắt, bỏ qua hay sửa test để qua, trừ khi spec đổi và bạn đã duyệt).

Cột "Trạng thái": **Pass** = đã có test tự động và đang pass; **Chưa viết** = sẽ viết trước khi code step tương ứng (viết xong phải fail đúng lý do rồi mới code).

Ba lớp kiểm tra, cả ba phải xanh trước khi báo xong:

1. `npm run verify`: typecheck, lint, 59 test trên PGlite, build.
2. `TEST_DATABASE_URL=... npm test`: 65 test trên Postgres thật, gồm 6 test đồng thời.
3. `npm run e2e`: 94 kiểm tra UAT trên trình duyệt.

Mọi test service chạy trên PGlite với migration thật, bắt đầu từ dữ liệu seed.

## Step 2: nền tảng (16 test, đang pass)

| ID | AC | Test case | Kết quả mong đợi | File | Trạng thái |
|---|---|---|---|---|---|
| T-UOM-1 | AC4 | Quy đổi 3 thùng (24), 4 lốc (6), 5 lẻ | 72, 24, 5 | `src/domain/uom.test.ts` | Pass |
| T-UOM-2 | AC4 | Số lượng 0, âm, thập phân; hệ số 0 | Báo lỗi | như trên | Pass |
| T-UOM-3 | AC4 | Tách 125 và 35 unit với thùng 24, lốc 6 | 5 thùng + 5 lẻ; 1 thùng + 1 lốc + 5 lẻ | như trên | Pass |
| T-UOM-4 | AC4 | Tách rồi gộp lại với 9 giá trị biên | Ra đúng số ban đầu | như trên | Pass |
| T-UOM-5 | AC4 | Hiển thị tiếng Việt | "5 thùng + 5 lẻ"; 0 ra "0" | như trên | Pass |
| T-SEED-1 | AC1 | Độ phủ dữ liệu seed | 13 SKU; đủ 5 trạng thái đơn bán, 2 kênh, 3 trạng thái PO | `tests/seed.test.ts` | Pass |
| T-SEED-2 | AC1 | Ledger khớp tồn | Mỗi SKU: `on_hand = SUM(qty_delta)` = số dư dòng ledger cuối | như trên | Pass |
| T-SEED-3 | AC1 | Reserved khớp đơn | Mỗi SKU: `reserved` = tổng `qty_base` của đơn CONFIRMED | như trên | Pass |
| T-SEED-4 | AC1 | Ledger xuất bán | Đơn SHIPPED/COMPLETED có đúng 1 SALE_OUT mỗi dòng, tổng khớp; trạng thái khác không có | như trên | Pass |
| T-SEED-5 | AC1 | Invoice | DRAFT không có; CONFIRMED/SHIPPED là ISSUED; COMPLETED là PAID; CANCELLED là VOID; tổng tiền = tổng dòng | như trên | Pass |
| T-SEED-6 | AC1 | Tình huống demo | Đúng 2 SKU sắp hết (LNS274, LNS_F2015); đơn nháp SO-000006 vượt tồn khả dụng | như trên | Pass |
| T-DEMO-1 | AC2 | Sửa bậy tồn kho rồi reset | 9 bảng giống hệt trước khi sửa | như trên | Pass |
| T-DEMO-2 | AC2 | Reset khi `DEMO_MODE` khác `true` | Bị từ chối | như trên | Pass |
| T-DB-1 | AC3 | Đặt `on_hand = -1`; đặt `reserved > on_hand` | DB từ chối | như trên | Pass |
| T-DB-2 | AC3 | Thêm đơn trùng (platform, mã đơn sàn) | DB từ chối | như trên | Pass |
| T-DB-3 | AC3 | Đơn ECOMMERCE thiếu mã đơn sàn; dòng hàng số lượng 0 | DB từ chối | như trên | Pass |

## Step 3: bán hàng (21 test, đang pass)

File: `src/domain/order-status.test.ts` (T-OST-1), `tests/order.test.ts` (còn lại). T-INV-1 chạy sau mỗi test qua `tests/helpers.ts`.

| ID | AC | Test case | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| T-OST-1 | AC5–7 | State machine đơn bán: mọi cặp trạng thái | Chỉ cho phép DRAFT→CONFIRMED, CONFIRMED→SHIPPED, SHIPPED→COMPLETED, DRAFT/CONFIRMED→CANCELLED | Pass |
| T-ORD-1 | AC5 | Tạo đơn nháp sỉ nhiều dòng, nhiều UoM | `qty_base`, giá snapshot, tổng tiền đúng; tồn kho không đổi | Pass |
| T-ORD-2 | AC5 | Tạo đơn không có dòng nào; số lượng 0; SKU ngừng bán; UoM không tồn tại cho SKU | Báo lỗi, không tạo gì | Pass |
| T-ORD-3 | AC5 | Sửa dòng đơn DRAFT; sửa đơn đã CONFIRMED | DRAFT sửa được và tính lại tổng; CONFIRMED bị từ chối | Pass |
| T-ORD-4 | AC5 | Đổi giá sản phẩm sau khi tạo đơn | Giá trên đơn và invoice không đổi | Pass |
| T-CONF-1 | AC5 | Xác nhận đơn đủ hàng | CONFIRMED; `reserved` tăng đúng `qty_base`; `on_hand` và ledger không đổi; có 1 invoice ISSUED đúng tổng | Pass |
| T-CONF-2 | AC5 | Xác nhận SO-000006 (thiếu LNS274) | Lỗi nêu SKU, số cần, số khả dụng; đơn vẫn DRAFT; tồn và invoice không đổi (kể cả dòng đủ hàng) | Pass |
| T-CONF-3 | AC5 | Hai dòng cùng SKU cộng lại vượt tồn | Bị từ chối | Pass |
| T-CONF-4 | AC5 | Xác nhận đúng bằng số khả dụng | Thành công, khả dụng = 0, SKU chuyển cờ sắp hết | Pass |
| T-CONF-5 | AC6 | Xác nhận 2 lần cùng đơn | Lần 2 báo lỗi; `reserved` chỉ tăng 1 lần; chỉ 1 invoice | Pass |
| T-SHIP-1 | AC6 | Xuất kho đơn CONFIRMED | SHIPPED; `on_hand` và `reserved` cùng giảm `qty_base`; 1 dòng SALE_OUT mỗi dòng hàng, `balance_after` đúng | Pass |
| T-SHIP-2 | AC6 | Xuất kho 2 lần; xuất đơn DRAFT | Bị từ chối; kho chỉ trừ 1 lần | Pass |
| T-COMP-1 | AC6 | Hoàn tất đơn SHIPPED | COMPLETED; invoice PAID, có `paid_at`; kho không đổi | Pass |
| T-CAN-1 | AC7 | Huỷ đơn DRAFT | CANCELLED; kho không đổi; không có invoice | Pass |
| T-CAN-2 | AC7 | Huỷ đơn CONFIRMED | CANCELLED; `reserved` nhả đúng; invoice VOID; ledger không đổi | Pass |
| T-CAN-3 | AC7 | Huỷ đơn SHIPPED, COMPLETED hoặc đã CANCELLED | Bị từ chối; không đổi gì | Pass |
| T-ECO-1 | AC8 | Nhập đơn sàn đủ hàng | Vào thẳng CONFIRMED, có invoice, giữ hàng | Pass |
| T-ECO-2 | AC8 | Nhập đơn sàn thiếu hàng | Lưu DRAFT, trả về danh sách thiếu, kho không đổi | Pass |
| T-ECO-3 | AC8 | Nhập trùng (platform, mã đơn sàn) | Lỗi tiếng Việt rõ ràng, không tạo đơn thứ 2 | Pass |
| T-INV-1 | AC5–8 | Sau mỗi test ở trên | `on_hand = SUM(ledger)` và `reserved` = tổng đơn CONFIRMED (hàm kiểm tra bất biến dùng chung) | Pass |

## Step 4: kho và nhập hàng (16 test, đang pass)

File: `src/domain/po-status.test.ts` (T-PST-1, phần domain của T-LOW-2), `tests/purchase.test.ts` (còn lại). T-INV-1 cũng chạy sau mỗi test ở đây.

| ID | AC | Test case | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| T-PST-1 | AC9 | State machine PO: mọi cặp trạng thái | Chỉ cho phép DRAFT→ORDERED, ORDERED→RECEIVED, DRAFT/ORDERED→CANCELLED | Pass |
| T-PO-1 | AC9 | Tạo PO nháp, đặt hàng | Kho không đổi; ORDERED có `ordered_at` | Pass |
| T-PO-2 | AC9 | Nhận đủ PO-000002 | RECEIVED; `on_hand` tăng `qty × factor`; 1 dòng RECEIPT_IN mỗi dòng hàng | Pass |
| T-PO-3 | AC9 | Nhận thiếu; nhận 0 một dòng | Cộng đúng số thực nhận; dòng nhận 0 không sinh ledger | Pass |
| T-PO-4 | AC9 | Nhận 2 lần; nhận PO DRAFT hoặc CANCELLED | Bị từ chối; kho cộng 1 lần | Pass |
| T-PO-5 | AC9 | Số nhận âm, thập phân; nhận 0 toàn bộ; dòng không thuộc PO | Bị từ chối; PO vẫn ORDERED; kho không đổi | Pass |
| T-PO-6 | AC9 | Huỷ PO DRAFT/ORDERED; huỷ PO RECEIVED | Huỷ được và kho không đổi; RECEIVED bị từ chối | Pass |
| T-ADJ-1 | AC10 | Điều chỉnh tăng, giảm có lý do | `on_hand` đổi đúng; ledger ADJUSTMENT có ghi chú | Pass |
| T-ADJ-2 | AC10 | Hàng huỷ; hàng huỷ số dương | Ledger DAMAGE_OUT âm, `on_hand` giảm; số dương bị từ chối | Pass |
| T-ADJ-3 | AC10 | Giảm làm `on_hand < reserved` hoặc âm; delta = 0; thiếu lý do | Bị từ chối | Pass |
| T-LOW-1 | AC11 | Danh sách sắp hết sau seed | Đúng LNS274, LNS_F2015; LNS_F2015 có "đang về" 50 từ PO-000002 | Pass |
| T-LOW-2 | AC11 | Biên `available = reorder_level` và `reorder_level + 1` | Bằng thì gắn cờ; lớn hơn 1 thì không | Pass |
| T-LOW-3 | AC11 | Nhận PO cho SKU đang gắn cờ | Cờ tắt | Pass |
| T-LOW-4 | AC11 | Tạo PO đề xuất: mặc định, chọn tay SKU, SKU không sắp hết | PO DRAFT, số lượng = `reorder_qty` quy ra thùng (làm tròn lên); mặc định bỏ qua SKU đã có hàng đang về; SKU không sắp hết bị từ chối | Pass |

## Step 5: danh mục, danh sách, đồng thời (12 test, đang pass)

| ID | AC | Test case | Kết quả mong đợi | File | Trạng thái |
|---|---|---|---|---|---|
| T-CAT-1 | AC12 | Tạo sản phẩm mới 3 đơn vị | Có đủ UNIT/PACK/CARTON với hệ số và giá đúng; tồn 0, gắn cờ sắp hết; nhập tồn đầu bằng điều chỉnh rồi lên đơn được | `tests/catalog.test.ts` | Pass |
| T-CAT-2 | AC12 | SKU trùng, SKU rỗng, thùng 0, thùng không chia hết cho lốc, giá âm, có lốc mà thiếu giá lốc | Bị từ chối, không tạo gì | như trên | Pass |
| T-CAT-3 | AC12 | Sửa tên, giá, ngưỡng; ngừng kinh doanh | Giá đổi nhưng hệ số giữ nguyên; ngưỡng mới làm đổi cờ; SKU ngừng bán biến khỏi tồn kho và bảng chọn | như trên | Pass |
| T-CAT-4 | AC12 | Đổi chuỗi tiền sang cents ("24", "24.5", "$1,284.70", "0.07", "19.99"; và 5 chuỗi sai) | Đúng từng cent, không dùng số thực; chuỗi sai bị từ chối | như trên | Pass |
| T-LIST-1 | AC12 | Danh sách đơn bán, lọc trạng thái và kênh | 7 đơn, mới nhất trước, lọc đúng | như trên | Pass |
| T-LIST-2 | AC12 | Danh sách invoice, đơn nhập, sổ kho theo SKU | Đúng thứ tự và số liệu seed | như trên | Pass |
| T-CONC-1 | AC5 | 2 đơn cùng lúc tranh hết tồn 1 SKU | Đúng 1 đơn được xác nhận, đơn kia báo thiếu hàng | `tests/concurrency.pg.test.ts` | Pass (Postgres thật) |
| T-CONC-2 | AC6 | Xuất kho cùng 1 đơn 5 lần cùng lúc | Kho trừ 1 lần | như trên | Pass (Postgres thật) |
| T-CONC-3 | AC9 | Nhận cùng 1 đơn nhập 5 lần cùng lúc | Kho cộng 1 lần | như trên | Pass (Postgres thật) |
| T-CONC-4 | AC10 | 10 điều chỉnh đồng thời trên 1 SKU | Tồn đúng, số dư ledger nối tiếp không lệch | như trên | Pass (Postgres thật) |
| T-CONC-5 | AC8 | Nhập cùng mã đơn sàn 2 lần cùng lúc | 1 đơn; request thua nhận thông báo "đã tồn tại" | như trên | Pass (Postgres thật) |
| T-CONC-6 | AC5 | 6 đơn giữ 2 SKU theo thứ tự ngược nhau | Không deadlock, cả 6 thành công | như trên | Pass (Postgres thật) |

Nhóm T-CONC chỉ chạy khi có `TEST_DATABASE_URL` (Postgres thật, nhiều kết nối); với `npm run verify` mặc định chúng được bỏ qua có chủ đích vì PGlite chỉ có 1 kết nối. Khi có `TEST_DATABASE_URL`, toàn bộ 65 test chạy trên Postgres thật. Đã thử gỡ khoá dòng `FOR UPDATE`: T-CONC-4 và T-CONC-6 fail, tức là test bắt được lỗi thật.

## Kịch bản UAT trên trình duyệt (94 kiểm tra, đang pass)

Tự động hoá bằng `e2e/uat.mjs` (headless Chrome, `npm run e2e`), chạy trên bản build production với Postgres cục bộ. Kết quả từng kiểm tra: `docs/reports/uat/results.json`; ảnh chụp cùng thư mục.

| ID | AC | Kịch bản | Kết quả mong đợi | Số kiểm tra | Trạng thái |
|---|---|---|---|---|---|
| U-0 | AC2 | Reset về trạng thái ban đầu | Tổng quan: 1 nháp, 2 chờ xuất, 2 chờ thu tiền, 2 SKU sắp hết | 1 | Pass |
| U-1 | AC12 | Sales tạo đơn sỉ → xác nhận → Kho xuất → Sales hoàn tất | Trạng thái, tồn kho (giữ 36, rồi trừ 36), sổ kho, hoá đơn đúng ở từng bước; mỗi vai trò chỉ thấy nút của mình | 17 | Pass |
| U-2 | AC12 | Xác nhận SO-000006 | Cảnh báo trước trên trang đơn; bấm xác nhận báo "LNS274 cần 60, khả dụng 40"; đơn vẫn nháp; kho không đổi | 4 | Pass |
| U-3 | AC12 | Nhập đơn Walmart, rồi nhập lại cùng mã | Lần 1 vào thẳng đã xác nhận, có hoá đơn, giữ hàng; lần 2 báo trùng, không tạo đơn | 7 | Pass |
| U-4 | AC12 | Huỷ đơn đã xác nhận SO-000004 | Đơn huỷ, hoá đơn huỷ, nhả 30 lẻ | 4 | Pass |
| U-5 | AC12 | Cảnh báo sắp hết → PO đề xuất → đặt → nhận 9/10 thùng | SKU có hàng đang về không được chọn sẵn; quên nhà cung cấp bị báo; đang về 100; nhận xong tồn 130, cờ tắt, sổ kho +90 | 13 | Pass |
| U-6 | AC12 | Hàng huỷ, kiểm kê tăng theo thùng, thiếu lý do, giảm quá số đang giữ | Sổ kho ghi đúng loại, số, lý do; 2 trường hợp sai bị từ chối | 8 | Pass |
| U-7 | AC12 | Xem và in hoá đơn | Đủ người bán, Bill to, Ship to, dòng hàng, tổng; bản in ẩn menu; xuất được PDF | 12 | Pass |
| U-8 | AC2 | Reset sau khi làm hết các kịch bản | Số liệu, 7 đơn, tồn kho về như ban đầu; sản phẩm tạo thử bị xoá | 4 | Pass |
| U-9 | AC12 | 9 trang ở chiều rộng điện thoại 390px | Không tràn ngang | 9 | Pass |
| U-10 | AC12 | Sales không thêm được sản phẩm; Admin tạo sản phẩm và sửa giá | Sản phẩm mới tồn 0, gắn cờ; giá mới hiện trong bảng; đơn cũ giữ giá đã chốt | 5 | Pass |
| U-11 | AC12 | Trang "Kịch bản UAT" trong app | Có 9 kịch bản; 8 liên kết "Bắt đầu" đều mở được | 9 | Pass |
| CHUNG | — | Lỗi JavaScript trên trình duyệt trong suốt quá trình | Không có | 1 | Pass |

Chưa kiểm: bản deploy trên Vercel + Neon (Step 6).
