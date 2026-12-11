# CLAUDE.md — OMS MVP 1.0 (Sondoong Labs test)

File này là nguồn sự thật về kiến trúc và quy tắc code. Mọi lượt code phải bám theo; nếu cần đi lệch, cập nhật file này trước rồi mới code.

## 1. Sản phẩm

Order Management System cho doanh nghiệp bán sỉ thực phẩm (Phase 1 của lộ trình ERP). Mục tiêu: 1 web app phục vụ UAT, đúng nghiệp vụ, dễ demo, dễ giải thích.

Trong phạm vi MVP 1.0:
- Catalogue sản phẩm + bảng giá theo đơn vị (UNIT / PACK / CARTON).
- Đơn bán 2 kênh: `WHOLESALE` và `ECOMMERCE`; mỗi đơn đã xác nhận có đúng 1 Invoice (in được).
- Tồn kho 1 kho: on hand / reserved / available, Stock Ledger, điều chỉnh & hàng huỷ.
- Cảnh báo tồn thấp theo `reorder_level`, tạo PO đề xuất, nhận hàng nhập kho.
- Demo mode: seed data, nút Reset, chuyển vai trò (Sales / Kho / Admin) không cần đăng nhập.

Ngoài phạm vi (không code, chỉ ghi trong báo cáo): auth/phân quyền thật, đa kho, lô & hạn dùng (FEFO), trả hàng, công nợ & thanh toán từng phần, nhận hàng nhiều đợt, tích hợp API sàn, thuế/hoá đơn điện tử.

## 2. Tech stack

- Next.js 16 (App Router) + TypeScript strict, deploy Vercel. API của Next 16 khác các bản cũ: đọc `AGENTS.md` và tài liệu trong `node_modules/next/dist/docs/` trước khi viết code Next.
- Cache Components đang tắt; trang đọc DB khai báo `export const dynamic = "force-dynamic"`.
- PostgreSQL trên Neon (pooled connection), Drizzle ORM + driver `pg`, `casing: "snake_case"`.
- Tailwind CSS 4 với vài component tự viết trong `src/components/ui.tsx` (không dùng shadcn/ui), Zod để validate ở server action.
- Vitest; test service/seed chạy trên PGlite (Postgres in-memory) với migration thật, hoặc trên Postgres thật khi có `TEST_DATABASE_URL`.
- `embedded-postgres` (dev): Postgres cục bộ để chạy thử không cần Neon. `puppeteer-core` (dev): kịch bản UAT trên trình duyệt.
- Không thêm thư viện state management, không tách backend riêng.

## 3. Cấu trúc thư mục

```
src/
  app/                    # routes + UI; chỉ gọi services, không chứa nghiệp vụ
    page.tsx, orders/, invoices/, inventory/, purchase-orders/, products/, uat/
    actions/              # server actions mỏng; _run.ts là khung chung, schemas.ts là Zod
  domain/                 # TS thuần, không import DB/Next. Có unit test.
    uom.ts                # quy đổi đơn vị
    order-status.ts       # state machine đơn bán
    po-status.ts          # state machine đơn nhập
    money.ts              # tính tiền bằng integer cents
    stock.ts              # available, cờ tồn thấp
    errors.ts             # DomainError
  server/
    db/                   # schema.ts, client.ts, seed.ts, seed-data.ts
    services/             # use case, mỗi hàm = 1 transaction
      inventory.service.ts   # NƠI DUY NHẤT được ghi stock_levels & stock_movements
      order.service.ts
      invoice.service.ts
      purchase.service.ts
      catalog.service.ts     # sản phẩm, khách hàng, nhà cung cấp
      demo.service.ts        # reset + seed
  components/             # UI dùng chung; file có "use client": action-form, lines-editor, nav, print-button
  lib/                    # format, permissions (thuần), role (cookie), page-helpers, doc-no
drizzle/                  # migration SQL sinh bởi drizzle-kit, có commit
scripts/seed.ts           # CLI reset + seed
scripts/local-db.ts       # Postgres cục bộ (embedded-postgres)
e2e/uat.mjs               # kịch bản UAT trên trình duyệt
tests/                    # test tích hợp trên PGlite (test-db.ts là helper)
docs/                     # specs, plans, status, backlog, reports
```

Service nhận `db: Db` làm tham số đầu (không tự gọi `getDb()`), để test truyền PGlite vào.

Chiều phụ thuộc: `app -> server/services -> domain` và `server/services -> server/db`. `domain` không phụ thuộc gì.

## 4. Quy tắc nghiệp vụ bất biến

### 4.1 Đơn vị (UoM)
- Tồn kho và ledger luôn lưu theo **đơn vị cơ sở (UNIT)**, kiểu integer.
- `product_uoms.factor_to_base`: UNIT = 1, PACK = số unit/pack, CARTON = số unit/carton.
- Dòng đơn lưu `uom`, `qty`, `factor_snapshot`, `qty_base = qty * factor_snapshot`. Mọi tác động kho dùng `qty_base`.
- Hiển thị tồn kho dạng "12 carton + 5 unit" là việc của UI (`domain/uom.ts`), không lưu DB.
- Pallet chỉ là thông tin ghi chú trên phiếu nhập, không phải UoM.

### 4.2 Vòng đời đơn bán và tác động kho

| Chuyển trạng thái | Kho | Invoice |
|---|---|---|
| tạo `DRAFT` | không | không |
| `DRAFT -> CONFIRMED` | kiểm tra available đủ; `reserved += qty_base` | tạo, `ISSUED` |
| `CONFIRMED -> SHIPPED` | `on_hand -= qty_base`, `reserved -= qty_base`, ghi ledger `SALE_OUT` | giữ nguyên |
| `SHIPPED -> COMPLETED` | không | `PAID` |
| `DRAFT -> CANCELLED` | không | không |
| `CONFIRMED -> CANCELLED` | `reserved -= qty_base` | `VOID` |

- Không huỷ được đơn đã `SHIPPED` (trả hàng là Phase sau).
- Chỉ đơn `DRAFT` mới sửa được dòng hàng.
- Đơn `ECOMMERCE` nhập vào là `CONFIRMED` luôn (sàn đã thu tiền); nếu thiếu hàng thì giữ `DRAFT` và báo thiếu.

### 4.3 Đơn nhập (PO)
- `DRAFT -> ORDERED -> RECEIVED`, hoặc `DRAFT/ORDERED -> CANCELLED`.
- Nhận hàng 1 lần: nhập `qty_received` thực tế từng dòng; `on_hand += qty_received_base`, ghi ledger `RECEIPT_IN`.
- Số thực nhận có thể ít hoặc nhiều hơn số đặt; dòng nhận 0 không sinh ledger; nhận 0 toàn bộ bị từ chối (phải huỷ PO).
- PO đề xuất: số lượng = `reorder_qty` quy ra thùng, làm tròn lên; mặc định bỏ qua SKU đã có hàng đang về (PO `ORDERED`).

### 4.4 Tồn kho
- `available = on_hand - reserved`. Cờ tồn thấp khi `available <= reorder_level`.
- Điều chỉnh (`ADJUSTMENT`, `DAMAGE_OUT`) bắt buộc có lý do, không được làm `on_hand < reserved`; `DAMAGE_OUT` luôn âm.
- Ledger chỉ thêm, không sửa/xoá. Loại: `OPENING`, `RECEIPT_IN`, `SALE_OUT`, `ADJUSTMENT`, `DAMAGE_OUT`. Mỗi dòng có `qty_delta` (có dấu), `balance_after`, `ref_type`, `ref_id`.
- Luôn đúng: `stock_levels.on_hand = SUM(stock_movements.qty_delta)` theo từng sản phẩm.

## 5. Quy tắc code

1. Mọi thay đổi tồn kho đi qua `inventory.service.ts`. Không file nào khác được `update(stockLevels)` hay `insert(stockMovements)`. Ngoại lệ duy nhất: `server/db/seed.ts` trên DB rỗng.
2. Mỗi use case là 1 DB transaction. Trong transaction: khoá các dòng `stock_levels` bằng `SELECT ... FOR UPDATE` theo thứ tự `product_id` tăng dần.
3. Chuyển trạng thái phải có điều kiện: `UPDATE ... SET status = :next WHERE id = :id AND status = :expected`; nếu 0 dòng thì báo lỗi, không làm gì thêm (chống bấm 2 lần / trừ kho trùng).
4. Tính hợp lệ của chuyển trạng thái lấy từ `domain/*-status.ts`, không viết `if` rải rác.
5. Tiền là integer cents (USD). Số lượng là integer. Không dùng float.
6. Dòng đơn và invoice lưu snapshot (sku, tên, giá, factor); không đọc lại giá hiện hành của sản phẩm.
7. Không xoá cứng sản phẩm/khách hàng đã có giao dịch; dùng `is_active`.
8. Server action: chữ ký `(prev, formData) => Promise<ActionState>`, bọc trong `runAction(permission, fn)` của `actions/_run.ts` (kiểm tra quyền, đổi `DomainError`/`ZodError` thành `{ error }`, revalidate, redirect nếu `fn` trả đường dẫn). Form dùng `<ActionForm>` để hiện lỗi. Lỗi nghiệp vụ dùng `DomainError` với thông báo tiếng Việt.
9. Ràng buộc DB là lớp chặn cuối: `CHECK (on_hand >= 0)`, `CHECK (reserved >= 0 AND reserved <= on_hand)`, `CHECK (qty > 0)`, `UNIQUE (platform, external_order_id)`, `UNIQUE (order_id)` trên invoices.
10. UI tiếng Việt; tên bảng, cột, enum, code tiếng Anh.
11. Logic trong `domain/` phải có unit test (quy đổi UoM, state machine, tính tổng tiền).
12. Reset demo chỉ chạy khi `DEMO_MODE=true`; seed phải tất định (cùng input cho cùng dữ liệu).
13. Vai trò demo (Sales / Kho / Admin) lưu trong cookie `oms_role`, mặc định Admin. Quyền định nghĩa ở `lib/permissions.ts`; UI ẩn nút theo quyền và server action kiểm tra lại.
14. Phần tử mà `e2e/uat.mjs` dựa vào mang thuộc tính `data-*` (`data-action`, `data-order-status`, `data-sku`...). Đổi UI thì giữ các thuộc tính này hoặc sửa kịch bản cùng lúc.

## 6. Lệnh

```
npm run dev          # chạy local (cần .env với DATABASE_URL)
npm run db:generate  # sinh migration sau khi sửa schema.ts
npm run db:migrate   # áp migration lên DB
npm run db:seed      # xoá sạch và seed dữ liệu demo
npm run db:setup     # migrate + seed
npm run test         # vitest
npm run verify       # typecheck + lint + test + build; phải xanh trước khi báo xong
npm run db:local     # bật Postgres cục bộ ở cổng 5433 (để nguyên terminal này)
npm run e2e          # kịch bản UAT; cần app đang chạy và CHROME_PATH nếu không tự tìm thấy Chrome
# Test trên Postgres thật, gồm test đồng thời:
#   TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres npm test
```

## 7. Định nghĩa "xong" cho mỗi tính năng

- Đi được trọn luồng trên UI với seed data, sau Reset vẫn chạy lại được.
- `npm run verify` xanh, và mọi test case đang "Pass" trong `docs/test-plan.md` vẫn pass.
- Test case của step đó trong `docs/test-plan.md` được viết trước khi code, và chuyển sang "Pass" khi xong. Không tắt, bỏ qua hay sửa test để qua.
- Bất biến ở mục 4.4 vẫn đúng sau khi thao tác.
