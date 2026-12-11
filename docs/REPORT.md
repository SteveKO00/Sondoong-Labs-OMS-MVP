# Báo cáo dự án: Order Management System MVP 1.0

Bài test Intern SWE 2026, Sondoong Labs.

| | |
|---|---|
| Live demo | https://sondoong-labs-oms-mvp.vercel.app |
| Mã nguồn | https://github.com/SteveKO00/Sondoong-Labs-OMS-MVP |
| Tài khoản | Không cần đăng nhập. Chọn vai trò Sales / Kho / Admin ở góc trên bên phải. |
| Dùng thử nhanh | Mở mục "Kịch bản UAT" trong app; bấm "Reset dữ liệu demo" để làm lại từ đầu. |

## 1. Tóm tắt dự án

Doanh nghiệp bán sỉ thực phẩm bán hàng qua hai kênh (bán sỉ theo invoice và sàn TMĐT), quản lý kho bằng một file Excel cá nhân của thủ kho. Đơn bán, hoá đơn và tồn kho nằm ở ba nơi không nối với nhau, nên số liệu dễ lệch: bán vượt tồn, trừ kho hai lần, không biết khi nào cần nhập hàng.

MVP 1.0 là một web app gom ba việc đó về một nguồn số liệu duy nhất:

- **Bán hàng:** tạo đơn sỉ hoặc nhập đơn sàn; đơn nào được xác nhận cũng có đúng một hoá đơn, in được.
- **Kho:** tồn kho tự cập nhật theo đơn bán và đơn nhập; mọi thay đổi đều có dòng trong sổ kho (thay cho file Excel).
- **Nhập hàng:** hệ thống gắn cờ SKU sắp hết và gợi ý đơn nhập; thủ kho đặt hàng, nhận hàng theo số thực nhận.
- **Danh mục và báo giá:** sản phẩm, quy cách đóng gói, giá theo lẻ / lốc / thùng.

### Phạm vi

| Có trong MVP 1.0 | Để Phase sau |
|---|---|
| Đơn bán 2 kênh, vòng đời 5 trạng thái | Đăng nhập và phân quyền thật |
| Hoá đơn sinh tự động, in được | Tích hợp API sàn, nhập đơn tự động |
| Tồn kho 1 kho: tồn thực / đang giữ / khả dụng | Đa kho, lô và hạn dùng (FEFO) |
| Sổ kho, điều chỉnh kiểm kê, hàng huỷ | Trả hàng, công nợ, thanh toán từng phần |
| Cảnh báo tồn thấp, đơn nhập đề xuất, nhận hàng | Nhận hàng nhiều đợt, dự báo nhu cầu |
| Danh mục, bảng giá theo đơn vị; khách sỉ, nhà cung cấp | Hoá đơn điện tử, thuế |
| Chế độ demo: dữ liệu mẫu, Reset, kịch bản UAT | |
| Xuất sổ kho CSV mở bằng Excel | |

## 2. Business flow

### 2.1 Bán hàng (sỉ và sàn TMĐT)

```mermaid
flowchart TD
  A1["Sales tạo đơn sỉ<br/>khách, SKU, đơn vị, số lượng"] --> D["NHÁP"]
  A2["Nhập đơn sàn<br/>sàn + mã đơn sàn"] --> C{"Đủ tồn khả dụng?"}
  D -->|Sales xác nhận| C
  C -->|Không| E["Báo thiếu từng SKU<br/>đơn giữ ở NHÁP"]
  C -->|Có| F["ĐÃ XÁC NHẬN<br/>giữ hàng + sinh hoá đơn"]
  F -->|Kho xuất hàng| G["ĐÃ XUẤT KHO<br/>trừ tồn thực, ghi sổ kho"]
  G -->|Sales xác nhận đã thu tiền| H["HOÀN TẤT<br/>hoá đơn: đã thanh toán"]
  D -->|Huỷ| X["ĐÃ HUỶ"]
  F -->|Huỷ| X2["ĐÃ HUỶ<br/>nhả hàng giữ, huỷ hoá đơn"]
  G --> L{"Khả dụng ≤ ngưỡng?"}
  L -->|Có| M["Gắn cờ sắp hết hàng"]
```

Điểm khác nhau giữa hai kênh chỉ ở đầu vào: đơn sàn đã được sàn thu tiền nên vào thẳng "đã xác nhận" nếu đủ hàng, và được chặn nhập trùng theo cặp (sàn, mã đơn sàn). Từ đó trở đi hai kênh đi chung một luồng.

### 2.2 Thời điểm tác động kho

| Chuyển trạng thái | Tồn thực | Đang giữ | Sổ kho | Hoá đơn |
|---|---|---|---|---|
| Tạo đơn nháp | — | — | — | — |
| Nháp → Đã xác nhận | — | tăng | — | Sinh mới, chưa thanh toán |
| Đã xác nhận → Đã xuất kho | giảm | giảm | Xuất bán | — |
| Đã xuất kho → Hoàn tất | — | — | — | Đã thanh toán |
| Đã xác nhận → Đã huỷ | — | giảm | — | Đã huỷ |
| Nháp → Đã huỷ | — | — | — | — |

**Khả dụng = tồn thực − đang giữ.** Giữ hàng lúc xác nhận và chỉ trừ lúc xuất giúp không bán vượt tồn mà con số tồn thực vẫn khớp với hàng đang nằm trong kho. Đơn đã xuất kho không huỷ được (trả hàng là Phase sau).

### 2.3 Cảnh báo sắp hết và nhập hàng

```mermaid
flowchart TD
  M["Danh sách sắp hết hàng<br/>khả dụng ≤ ngưỡng của SKU"] -->|Kho chọn SKU + nhà cung cấp| P["Đơn nhập NHÁP<br/>số lượng gợi ý theo thùng"]
  P -->|Đặt hàng| O["ĐÃ ĐẶT<br/>hiện ở cột 'Đang về'"]
  O -->|"Nhận hàng, nhập số thực nhận"| R["ĐÃ NHẬN<br/>cộng tồn thực, ghi sổ kho"]
  R --> N["Cờ sắp hết tự tắt"]
  P -->|Huỷ| X["ĐÃ HUỶ"]
  O -->|Huỷ| X
  K["Kiểm kê / hàng huỷ<br/>bắt buộc ghi lý do"] --> S["Sổ kho"]
  R --> S
```

## 3. Entity Relationship Diagram

```mermaid
erDiagram
  PRODUCTS ||--|{ PRODUCT_UOMS : "có đơn vị + giá"
  PRODUCTS ||--|| STOCK_LEVELS : "tồn hiện tại"
  PRODUCTS ||--o{ STOCK_MOVEMENTS : "sổ kho"
  CUSTOMERS ||--o{ SALES_ORDERS : "đặt"
  SALES_ORDERS ||--|{ SALES_ORDER_ITEMS : "gồm"
  SALES_ORDERS ||--o| INVOICES : "sinh"
  PRODUCTS ||--o{ SALES_ORDER_ITEMS : "được bán"
  SUPPLIERS ||--o{ PURCHASE_ORDERS : "cung cấp"
  PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_ITEMS : "gồm"
  PRODUCTS ||--o{ PURCHASE_ORDER_ITEMS : "được nhập"

```

| Bảng | Trường chính | Ghi chú |
|---|---|---|
| `products` | sku (duy nhất), name, spec_text, reorder_level, reorder_qty, is_active | Ngưỡng và số lượng gợi ý nhập tính theo đơn vị lẻ |
| `product_uoms` | product_id, uom (UNIT / PACK / CARTON), factor_to_base, price_cents | Mỗi sản phẩm một dòng cho mỗi đơn vị bán; UNIT luôn có hệ số 1 |
| `stock_levels` | product_id, on_hand, reserved | Một dòng mỗi sản phẩm; khả dụng = on_hand − reserved |
| `stock_movements` | product_id, type, qty_delta, balance_after, ref_type, ref_id, note, created_by | Sổ kho, chỉ thêm. Loại: tồn đầu, nhập kho, xuất bán, điều chỉnh, hàng huỷ |
| `customers` | code, name, type, address | Khách sỉ hoặc người mua trên sàn |
| `sales_orders` | order_no, channel, platform, external_order_id, customer_id, status, ship_to, bill_to, total_cents | (platform, external_order_id) là duy nhất |
| `sales_order_items` | order_id, product_id, uom, qty, factor_snapshot, qty_base, unit_price_cents, line_total_cents | Snapshot hệ số, giá, sku, tên tại lúc lên đơn |
| `invoices` | invoice_no, order_id (duy nhất), status, total_cents, issued_at, paid_at | Mỗi đơn tối đa một hoá đơn |
| `suppliers` | code, name, contact | |
| `purchase_orders` | po_no, supplier_id, status, expected_date, received_at | |
| `purchase_order_items` | po_id, product_id, uom, qty_ordered, factor_snapshot, qty_received, pallet_count | qty_received trống cho đến khi nhận hàng |


### Ba quyết định thiết kế chính

**Quy đổi đơn vị.** Tồn kho và sổ kho luôn lưu theo đơn vị lẻ, kiểu số nguyên. Mỗi sản phẩm khai báo hệ số quy đổi cho lốc và thùng. Dòng đơn lưu lại hệ số và giá tại thời điểm lên đơn (`factor_snapshot`, `unit_price_cents`), nên đổi giá hay quy cách về sau không làm lệch đơn cũ. Pallet chỉ là ghi chú trên đơn nhập vì số thùng mỗi pallet trong form mẫu của kho không cố định.

**Sổ kho chỉ thêm, không sửa.** Mỗi lần tồn thực đổi đều sinh một dòng có số thay đổi, số dư sau đó, chứng từ gốc, lý do và người ghi. Bất biến `tồn thực = tổng các dòng sổ kho` được kiểm sau mỗi test.

**Chặn sai số liệu ở nhiều lớp.**

| Tình huống | Cách chặn |
|---|---|
| Âm kho, giữ hàng quá tồn | Ràng buộc CHECK ở database + khoá dòng tồn kho trong transaction |
| Bấm 2 lần, trừ kho trùng | Chuyển trạng thái có điều kiện theo trạng thái hiện tại |
| Nhập trùng đơn sàn | UNIQUE (sàn, mã đơn sàn) |
| Sửa đơn đã xác nhận | Chỉ đơn nháp sửa được |
| Đổi giá sau khi lên đơn | Snapshot giá trên dòng đơn |
| Nhận một đơn nhập 2 lần | Kiểm tra trạng thái ĐÃ ĐẶT → ĐÃ NHẬN |
| Gõ nhầm số nhận (910 thay vì 9) | Nhận vượt số đặt phải tick xác nhận |
| Bán SKU đã ngừng kinh doanh | Không xác nhận được đơn nháp chứa SKU đó; đơn đã xác nhận vẫn xuất được |
| Nhiều người bấm Reset trên link chung | Khoá advisory: Reset chờ thao tác đang chạy, các lần Reset xếp hàng |
| Điều chỉnh làm tồn thực < đang giữ | Từ chối ở service + CHECK |
| Xoá sản phẩm đã có giao dịch | Chỉ cho ngừng kinh doanh, không xoá |

## 4. Techstack và lý do chọn

| Lớp | Công nghệ | Lý do |
|---|---|---|
| Ứng dụng | Next.js 16 (App Router), TypeScript | Một codebase cho cả giao diện và server; deploy Vercel miễn phí bằng một lần bấm |
| Database | PostgreSQL (Neon) | Bài toán kho cần transaction, khoá dòng và ràng buộc CHECK thật; Neon miễn phí và tự thức dậy khi có người mở link |
| ORM | Drizzle | Schema viết bằng TypeScript, migration là file SQL đọc được, transaction đầy đủ |
| Giao diện | Tailwind CSS, vài component tự viết | Nhanh, ít phụ thuộc, dùng được trên điện thoại |
| Kiểm tra dữ liệu | Zod | Kiểm tra đầu vào ở server action |
| Kiểm thử | Vitest, PGlite, Postgres cục bộ, headless Chrome | Test nghiệp vụ không cần hạ tầng; test đồng thời và UAT chạy trên Postgres và trình duyệt thật |

Phương án không chọn: app tĩnh lưu dữ liệu trong trình duyệt (GitHub Pages). Làm nhanh hơn, nhưng mỗi người một bộ số liệu và không thể hiện được việc chống trừ kho trùng khi nhiều người thao tác, trong khi đó chính là vấn đề của file Excel hiện tại.

### Kiến trúc

```mermaid
flowchart LR
  UI["Trang + form<br/>src/app, src/components"] --> ACT["Server actions<br/>kiểm tra quyền + dữ liệu vào"]
  ACT --> SVC["Services<br/>mỗi thao tác = 1 transaction"]
  SVC --> DOM["Domain thuần<br/>quy đổi đơn vị, state machine, tiền"]
  SVC --> DB[("PostgreSQL")]
  INV["inventory.service<br/>nơi duy nhất ghi tồn kho + sổ kho"] --> DB
  SVC --> INV
```

Quy tắc quan trọng nhất: chỉ một module (`inventory.service`) được ghi vào tồn kho và sổ kho; đơn bán và đơn nhập đều phải đi qua nó. Tiền lưu bằng cent, số lượng bằng số nguyên, không dùng số thực.

## 5. Kiểm thử

Danh sách test case chi tiết nằm ở `docs/test-plan.md`; test được viết trước khi code từng phần.

| Lớp | Nội dung | Kết quả |
|---|---|---|
| Test nghiệp vụ | 72 test: quy đổi đơn vị, state machine, vòng đời đơn bán, đơn nhập, điều chỉnh, cảnh báo, danh mục, ràng buộc database, phân quyền phía server, dữ liệu nhập bậy, bất biến kiến trúc | Pass |
| Test đồng thời (Postgres thật) | 8 test: hai đơn tranh hết tồn một SKU; bấm xuất kho / nhận hàng 5 lần cùng lúc; 10 điều chỉnh đồng thời; nhập trùng đơn sàn cùng lúc; không deadlock; Reset chen giữa thao tác | Pass |
| UAT trên trình duyệt | 14 kịch bản, 108 điểm kiểm tra, chạy tự động bằng headless Chrome trên bản build production, gồm cả màn hình điện thoại 390px | Pass |
| CI | GitHub Actions chạy 3 lớp trên mỗi pull request | Pass |
| Live (L4) | 14 kịch bản UAT, 108 điểm kiểm tra trên link Vercel + Neon | Pass |

Các lớp trên chạy với PostgreSQL cục bộ. Sau khi deploy, toàn bộ 14 kịch bản UAT (108 điểm kiểm tra) chạy lại trên link live https://sondoong-labs-oms-mvp.vercel.app ngày 2026-12-11: **108/108 pass**, không lỗi JavaScript.

## 6. Ý tưởng bổ sung về nghiệp vụ

### Đã làm trong MVP

- **Tách "tồn thực" và "khả dụng".** Sales nhìn số khả dụng để nhận đơn, kho nhìn số tồn thực để đối chiếu hàng; không ai phải tự trừ nhẩm đơn chưa xuất.
- **Cảnh báo thiếu hàng trước khi bấm.** Trang đơn nháp và form lên đơn hiện ngay SKU nào thiếu, thiếu bao nhiêu.
- **Cột "Đang về".** Thủ kho thấy SKU nào đã có đơn nhập đang trên đường, và hệ thống mặc định không đề xuất nhập lại SKU đó, tránh đặt trùng.
- **Đơn nhập đề xuất một lần bấm.** Từ danh sách sắp hết, số lượng gợi ý tính sẵn theo thùng.
- **Nhận hàng theo số thực nhận.** Hàng về thiếu thì ghi đúng số về, chênh lệch hiện rõ trên đơn nhập.
- **Hàng huỷ là một loại biến động riêng**, bắt buộc ghi lý do (file Excel của kho có cột "hàng huỷ").
- **Sổ kho ghi người thao tác** theo vai trò, làm nền cho audit log sau này.
- **Xuất sổ kho ra CSV/Excel** theo khoảng ngày, để thủ kho đối chiếu với file Excel đang dùng trong thời gian chuyển đổi.
- **Chặn gõ nhầm khi nhận hàng**: nhận vượt số đặt phải xác nhận.
- **Trang "Kịch bản UAT" và nút Reset** để người dùng nghiệp vụ tự kiểm thử nhiều lần mà không cần hướng dẫn.

### Đề xuất cho giai đoạn sau

- **Lô và hạn sử dụng (FEFO).** Với thực phẩm, xuất lô gần hết hạn trước và cảnh báo hàng cận date quan trọng ngang cảnh báo hết hàng.
- **Số ngày tồn còn lại.** Tính từ tốc độ bán gần đây để đặt ngưỡng nhập theo thời gian giao hàng của nhà cung cấp, thay cho ngưỡng cố định.
- **Tích hợp API sàn** (Walmart Marketplace, Amazon): kéo đơn tự động, đẩy tồn khả dụng ngược lên sàn để không bán vượt.
- **Xuất sổ kho dạng bảng theo ngày** (cột là ngày, như file Excel hiện tại), bên cạnh bản CSV từng dòng đã có.
- **Công nợ khách sỉ**: hạn thanh toán, thanh toán từng phần, báo cáo tuổi nợ.
- **Trả hàng và nhập lại kho**, đa kho, quét mã vạch khi xuất nhập.
- **Báo giá cho khách** xuất từ bảng giá thành PDF theo từng nhóm khách.

## 7. Giới hạn đã biết

- Không có đăng nhập; vai trò chỉ để minh hoạ phân việc, không phải bảo mật.
- Mỗi đơn nhập chỉ nhận một lần; chưa hỗ trợ giao nhiều đợt.
- Một kho, một loại tiền (USD), chưa có thuế và chiết khấu.

## 8. Ảnh màn hình

Tổng quan: việc cần xử lý, danh sách sắp hết hàng kèm đơn nhập đề xuất.

![Tổng quan](reports/uat/u0-dashboard.png)

Xác nhận đơn thiếu hàng: báo rõ SKU, số cần, số khả dụng.

![Thiếu hàng](reports/uat/u2-shortage.png)

Sổ kho của một SKU sau khi xuất bán.

![Sổ kho](reports/uat/u1-ledger.png)

Nhận hàng theo số thực nhận.

![Nhận hàng](reports/uat/u5-receive.png)

Hoá đơn.

![Hoá đơn](reports/uat/u7-invoice.png)
