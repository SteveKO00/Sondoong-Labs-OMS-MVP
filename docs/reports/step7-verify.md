# Verify: Step 7 (dựng lại repo, UAT Gate mới, vá P0/P1)

Ngày: 2026-12-11. Môi trường: container Linux, Node 22, Postgres 17 cục bộ (`embedded-postgres`), Chromium headless.

## Kết quả gate

| Lớp | Lệnh | Kết quả |
|---|---|---|
| Baseline sau khi dựng lại 93 file từ bản trước | `npm run verify`, `TEST_DATABASE_URL=… npm test`, `npm run e2e` | 59 pass (6 bỏ qua có chủ đích), 65/65, 94/94 sau khi thêm `src/app/icon.svg` (favicon nhị phân bị mất gây lỗi 404 trên console) |
| L1 | `npm run verify` | Xanh: 72 test pass, 8 test chỉ chạy trên Postgres thật được bỏ qua có chủ đích; typecheck, lint, build xanh |
| L2 | `TEST_DATABASE_URL=… npm run test:pg` | 80/80 pass, gồm 6 test đồng thời cũ và T-DEMO-3 |
| L3 | `npm run e2e` trên bản build production | 108/108 kiểm tra pass, 0 lỗi JavaScript |
| B-6 | `npm audit --omit=dev` | 0 lỗi |

Số test vitest (80) nhiều hơn số mã test case (73) vì một vài mã có nhiều `it`.

## Test mới (viết trước khi code)

| Test | Trước khi code | Sau khi code |
|---|---|---|
| T-PO-7 nhận vượt | Fail: nhận vượt không bị chặn | Pass |
| T-CAT-5 SKU ngừng bán | Fail: đơn nháp chứa SKU ngừng bán vẫn xác nhận được | Pass |
| T-CAT-6 khách / NCC | Fail: chưa có `createCustomer`, `createSupplier` | Pass |
| T-EXP-1 xuất sổ kho | Fail: chưa có `exportMovementsCsv` | Pass |
| T-DEMO-3 reset đồng thời | Fail: `deadlock detected` giữa TRUNCATE của Reset và huỷ đơn chạy cùng lúc | Pass sau khi thêm khoá advisory (thao tác nghiệp vụ giữ khoá chia sẻ, Reset giữ khoá độc quyền) |
| T-ECO-5, T-INVNO-1, T-PERM-1, T-VAL-1, T-ARCH-1, T-DEMO-4 | Pass ngay: kiểm hành vi đã có, nay được khoá bằng test | Pass |

T-INVNO-1 lần chạy đầu fail do chính test (giá lẻ LNS259 viết cứng sai); đã sửa test để đọc giá từ `product_uoms` trước khi viết code.

## Thay đổi chính

- `src/server/db/tx.ts`: `runTx` (khoá chia sẻ) cho mọi transaction nghiệp vụ, `runExclusiveTx` cho Reset.
- Nhận PO vượt số đặt phải tick "Xác nhận nhận vượt số đặt".
- Không xác nhận được đơn nháp có SKU đã ngừng kinh doanh; không lên đơn / PO cho khách / NCC đã ngừng giao dịch.
- Màn hình Khách sỉ (`/customers`) và Nhà cung cấp (`/suppliers`).
- Xuất sổ kho CSV theo khoảng ngày (`/inventory/export`, UTF-8 có BOM để Excel đọc đúng tiếng Việt).
- Hộp hỏi lại trước Huỷ đơn, Huỷ đơn nhập, Reset.
- CI `.github/workflows/ci.yml` chạy L1, L2, L3 trên mỗi PR; `npm run gate` chạy cả 3 lớp ở local.
- Quy tắc hoá đơn giữ như cũ theo quyết định ngày 2026-12-11: hoá đơn đơn sàn cũng chỉ PAID khi đơn hoàn tất.

## L4 — Live demo (2026-12-11)

Link: https://sondoong-labs-oms-mvp.vercel.app (Vercel, function ở `sin1`; Neon Postgres 17, `ap-southeast-1`).

| ID | Kết quả |
|---|---|
| L-1 | Pass. Migrate + seed lên Neon; kiểm tra sau seed: 13 sản phẩm, 7 đơn bán, 3 đơn nhập, 0 lệch sổ kho, 0 lệch hàng giữ. |
| L-2 | Pass. Các trang chính trả HTTP 200, không lỗi console (điểm CHUNG). |
| L-3 | Pass. `BASE_URL=<live> npm run e2e`: 108/108 điểm kiểm tra, 0 lỗi (`docs/reports/uat/results.json`). |
| L-4 | Pass. `DATABASE_URL`, `DEMO_MODE` là biến sensitive trên Vercel; Reset chạy được (U-0, U-11). |
| L-5 | Pass. Trang đầu tải được sau khi Neon ngủ; không lỗi. |
| L-6 | Pass. REPORT.md có link live + Git. |
| B-1, B-5 | Pass. GitHub Actions trên PR #1 xanh cả 3 job. |

Sự cố khi deploy và cách sửa:
- Build Vercel lỗi `STATIC_BUILD_NO_OUT_DIR` vì project chưa chọn Framework. Đặt Framework = Next.js, Node 22.
- Trang lỗi 500 `password authentication failed`: `DATABASE_URL` trên Vercel còn mật khẩu cũ trước khi xoay. Cập nhật chuỗi mới (`sslmode=verify-full`).
