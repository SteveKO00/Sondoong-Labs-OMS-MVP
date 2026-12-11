# CLAUDE.md — OMS MVP 1.0 (Sondoong Labs)

File này là nguồn sự thật về kiến trúc, quy tắc nghiệp vụ và quy trình kiểm thử. Mọi lượt code phải bám theo. Muốn đi lệch: sửa file này trước (và được người dùng duyệt), rồi mới code.

## 1. Sản phẩm

Order Management System cho doanh nghiệp bán sỉ thực phẩm, Phase 1 của lộ trình ERP. Mục tiêu: 1 web app phục vụ UAT, đúng nghiệp vụ, demo mượt, giải thích được.

Trong phạm vi MVP 1.0:
- Catalogue + bảng giá theo đơn vị `UNIT` / `PACK` / `CARTON`.
- Đơn bán 2 kênh `WHOLESALE` và `ECOMMERCE`; mọi đơn đã xác nhận có đúng 1 Invoice, in được.
- Tồn kho 1 kho: `on_hand` / `reserved` / `available`, Stock Ledger, điều chỉnh kiểm kê, hàng huỷ.
- Cảnh báo tồn thấp theo `reorder_level`, PO đề xuất, nhận hàng theo số thực nhận.
- Demo mode: seed tất định, nút Reset, chuyển vai trò Sales / Kho / Admin không cần đăng nhập, trang Kịch bản UAT.

Ngoài phạm vi (chỉ ghi trong báo cáo): auth thật, đa kho, lô & hạn dùng (FEFO), trả hàng, công nợ & thanh toán từng phần, nhận hàng nhiều đợt, tích hợp API sàn, thuế / hoá đơn điện tử.

## 2. Tech stack (đã chốt, không thêm thư viện khi chưa ghi vào đây)

- Next.js 16.5 (App Router) + React 19 + TypeScript strict. API của Next 16 khác bản cũ: đọc `AGENTS.md` và `node_modules/next/dist/docs/` trước khi viết code Next. Trang đọc DB khai báo `export const dynamic = "force-dynamic"`.
- PostgreSQL: Neon (pooled) trên production; `embedded-postgres` cho local; PGlite cho test.
- Drizzle ORM 0.45 + driver `pg`, `casing: "snake_case"`. Migration SQL do `drizzle-kit` sinh, có commit.
- Tailwind CSS 4 + component tự viết trong `src/components/ui.tsx`. Zod 4 validate ở server action.
- Vitest 5 (unit + tích hợp), `puppeteer-core` cho kịch bản UAT trình duyệt.
- Deploy: Vercel (Git integration) + Neon. CI: GitHub Actions.
- Không thêm state management, không tách backend riêng, không dùng ORM/DB khác.

## 3. Cấu trúc thư mục

```
src/
  app/                    # routes + UI; chỉ gọi services, không chứa nghiệp vụ
    page.tsx, orders/, invoices/, inventory/, purchase-orders/, products/, customers/, suppliers/, uat/
    actions/              # server actions mỏng; _run.ts là khung chung, schemas.ts là Zod
  domain/                 # TS thuần, không import DB/Next; bắt buộc có unit test
    uom.ts  order-status.ts  po-status.ts  money.ts  stock.ts  errors.ts
  server/
    db/                   # schema.ts, client.ts, seed.ts, seed-data.ts
    services/             # use case; mỗi hàm public = 1 transaction
      inventory.service.ts   # NƠI DUY NHẤT ghi stock_levels & stock_movements
      order.service.ts  invoice.service.ts  purchase.service.ts
      catalog.service.ts     # sản phẩm, khách hàng, nhà cung cấp
      demo.service.ts        # reset + seed (có advisory lock)
  components/             # UI dùng chung; file "use client": action-form, lines-editor, nav, print-button, confirm-button
  lib/                    # format, permissions (thuần), role (cookie), page-helpers, doc-no
drizzle/                  # migration SQL
scripts/                  # seed.ts (CLI reset + seed), local-db.ts (embedded-postgres)
e2e/uat.mjs               # kịch bản UAT trình duyệt, chạy được với BASE_URL bất kỳ (local hoặc live)
tests/                    # test tích hợp; *.pg.test.ts chỉ chạy khi có TEST_DATABASE_URL
docs/                     # specs, plans, status, backlog, test-plan.md (UAT Gate), reports/, REPORT.md
.github/workflows/ci.yml  # verify + test Postgres thật
```

Service nhận `db: Db` làm tham số đầu (không tự gọi `getDb()`), để test truyền PGlite / Postgres vào.

Chiều phụ thuộc: `app -> server/services -> domain`, `server/services -> server/db`. `domain` không phụ thuộc gì. Kiểm bằng test T-ARCH-1.

## 4. Bất biến nghiệp vụ

### 4.1 Đơn vị (UoM)
- Tồn kho và ledger luôn lưu theo đơn vị cơ sở (`UNIT`), số nguyên.
- `product_uoms.factor_to_base`: UNIT = 1, PACK = số unit/pack, CARTON = số unit/carton; CARTON chia hết cho PACK.
- Dòng đơn lưu `uom`, `qty`, `factor_snapshot`, `qty_base = qty * factor_snapshot` (có CHECK). Mọi tác động kho dùng `qty_base`.
- Hiển thị "5 thùng + 1 lốc + 5 lẻ" là việc của `domain/uom.ts`, không lưu DB. Pallet chỉ là ghi chú trên PO.

### 4.2 Vòng đời đơn bán, tác động kho và invoice

| Chuyển trạng thái | Kho | Invoice |
|---|---|---|
| tạo `DRAFT` | không | không |
| `DRAFT -> CONFIRMED` | kiểm `available` đủ cho tổng `qty_base` theo SKU; `reserved += qty_base` | tạo mới, `ISSUED` (cả 2 kênh) |
| `CONFIRMED -> SHIPPED` | `on_hand -= qty_base`, `reserved -= qty_base`, ledger `SALE_OUT` mỗi dòng | giữ nguyên |
| `SHIPPED -> COMPLETED` | không | `PAID`, ghi `paid_at` (cả 2 kênh) |
| `DRAFT -> CANCELLED` | không | không có |
| `CONFIRMED -> CANCELLED` | `reserved -= qty_base` | `VOID` |

- Chỉ đơn `DRAFT` sửa được dòng hàng. Không huỷ được đơn `SHIPPED` / `COMPLETED` (trả hàng là Phase sau).
- Đơn `ECOMMERCE` nhập vào: đủ hàng thì vào thẳng `CONFIRMED`; thiếu thì lưu `DRAFT` và báo thiếu từng SKU. `(platform, external_order_id)` là duy nhất.
- SKU ngừng bán: không thêm vào đơn mới, không xác nhận đơn `DRAFT` chứa nó; đơn đã `CONFIRMED` vẫn xuất được.

### 4.3 Đơn nhập (PO)
- `DRAFT -> ORDERED -> RECEIVED`, hoặc `DRAFT/ORDERED -> CANCELLED`.
- Nhận 1 lần, nhập `qty_received` thực tế từng dòng; `on_hand += qty_received * factor_snapshot`, ledger `RECEIPT_IN`.
- Dòng nhận 0 không sinh ledger; nhận 0 toàn bộ bị từ chối (phải huỷ PO).
- Nhận vượt số đặt được phép nhưng phải tick xác nhận "nhận vượt"; thiếu xác nhận thì từ chối.
- PO đề xuất: số lượng = `reorder_qty` quy ra thùng, làm tròn lên; mặc định bỏ qua SKU đã có PO `ORDERED`; bắt buộc chọn nhà cung cấp.

### 4.4 Tồn kho & ledger
- `available = on_hand - reserved`. Cờ sắp hết khi `available <= reorder_level`.
- `ADJUSTMENT` / `DAMAGE_OUT` bắt buộc có lý do, `delta <> 0`, không làm `on_hand < reserved`; `DAMAGE_OUT` luôn âm.
- Ledger chỉ thêm, không sửa / xoá. Loại: `OPENING`, `RECEIPT_IN`, `SALE_OUT`, `ADJUSTMENT`, `DAMAGE_OUT`. Mỗi dòng có `qty_delta` (có dấu), `balance_after`, `ref_type`, `ref_id`, `note`, `created_by`.
- Luôn đúng sau mọi thao tác (T-INV-1): `on_hand = SUM(qty_delta)` theo SKU; `reserved = SUM(qty_base)` của đơn `CONFIRMED` theo SKU; `balance_after` dòng cuối = `on_hand`.

### 4.5 Demo / Reset
- Reset chỉ chạy khi `DEMO_MODE=true`, trong 1 transaction, giữ `pg_advisory_xact_lock` để 2 lần reset đồng thời không chồng nhau.
- Seed tất định (mốc ngày cố định), sau reset 11 bảng giống hệt snapshot seed.
- UI bắt buộc hỏi lại trước khi Reset và trước khi huỷ đơn / PO.

## 5. Quy tắc code

1. Mọi ghi `stock_levels` / `stock_movements` đi qua `inventory.service.ts`. Ngoại lệ duy nhất: `server/db/seed.ts`.
2. Mỗi use case là 1 transaction. Khoá `stock_levels` bằng `SELECT ... FOR UPDATE` theo `product_id` tăng dần (chống deadlock).
3. Chuyển trạng thái có điều kiện: `UPDATE ... SET status = :next WHERE id = :id AND status = :expected`; 0 dòng thì báo lỗi, không làm gì thêm.
4. Tính hợp lệ của chuyển trạng thái lấy từ `domain/*-status.ts`, không viết `if` rải rác.
5. Tiền là integer cents (USD), số lượng là integer. Không dùng float, kể cả khi parse chuỗi tiền.
6. Dòng đơn / invoice dùng snapshot (sku, tên, giá, factor); không đọc lại giá hiện hành.
7. Không xoá cứng sản phẩm / khách / NCC đã có giao dịch; dùng `is_active`.
8. Server action: `(prev, formData) => Promise<ActionState>`, bọc trong `runAction(permission, fn)` (kiểm quyền phía server, đổi `DomainError`/`ZodError` thành `{ error }` tiếng Việt, revalidate, redirect). Không bao giờ trả lỗi DB thô ra UI.
9. Ràng buộc DB là lớp chặn cuối: CHECK tồn không âm, `reserved <= on_hand`, `qty > 0`, `qty_base = qty * factor`, UNIQUE `(platform, external_order_id)`, UNIQUE `invoices.order_id`.
10. UI tiếng Việt; tên bảng, cột, enum, code tiếng Anh.
11. Logic trong `domain/` phải có unit test.
12. Vai trò demo lưu cookie `oms_role` (mặc định Admin). Quyền định nghĩa ở `lib/permissions.ts`; UI ẩn nút theo quyền và server action kiểm lại.
13. Phần tử mà `e2e/uat.mjs` dựa vào mang `data-*` (`data-action`, `data-order-status`, `data-sku`...). Đổi UI thì giữ thuộc tính hoặc sửa kịch bản cùng commit.
14. Không commit `.env`, secret, connection string.

## 6. Lệnh

```
npm run dev          # chạy local (cần .env với DATABASE_URL)
npm run db:local     # Postgres cục bộ cổng 5433 (để nguyên terminal)
npm run db:generate  # sinh migration sau khi sửa schema.ts
npm run db:setup     # migrate + seed
npm run test         # vitest (PGlite)
npm run verify       # typecheck + lint + test + build
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres npm test   # gồm test đồng thời
npm run e2e          # UAT trình duyệt; BASE_URL (mặc định http://localhost:3000), CHROME_PATH nếu cần
npm run gate         # chạy lần lượt cả 3 lớp ở local và in bảng tổng kết
```

## 7. Mandatory Test & UAT Gate (bắt buộc)

Danh sách đầy đủ: `docs/test-plan.md`. Quy định:

1. Không chuyển step, không merge, không deploy khi chưa pass 100% các test case ở trạng thái "Pass" trong `docs/test-plan.md`, ở đủ các lớp:
   - L1 `npm run verify` xanh (test `*.pg.test.ts` được bỏ qua có chủ đích);
   - L2 `TEST_DATABASE_URL=... npm test` pass toàn bộ, gồm test đồng thời;
   - L3 `npm run e2e` pass toàn bộ kiểm tra, 0 lỗi JavaScript;
   - L4 (trước khi nộp) Live gate: `BASE_URL=<link live> npm run e2e` và checklist L-* pass.
2. Test của step mới được viết trước, phải fail đúng lý do, rồi mới code.
3. Cấm tắt, `skip`, `only`, nới assertion hay sửa test để qua. Muốn đổi test phải đổi spec và được người dùng duyệt.
4. Mỗi lần báo xong ghi bằng chứng vào `docs/reports/<step>-verify.md`: lệnh, số test pass / tổng, commit hash, phần chưa kiểm.
5. Test fail: chỉ chạy lại test fail khi đang sửa, nhưng trước khi báo xong phải chạy lại đủ cả lớp.
