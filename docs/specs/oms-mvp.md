# Spec: OMS MVP 1.0

Trạng thái: đã duyệt (Cổng A) ngày 2026-12-08. Quy tắc nghiệp vụ chi tiết nằm ở `CLAUDE.md` mục 4; file này chỉ ghi phạm vi và tiêu chí chấp nhận.

## Phạm vi

Catalogue + bảng giá theo UoM; đơn bán 2 kênh có invoice; tồn kho 1 kho với ledger; cảnh báo tồn thấp và đơn nhập; demo mode. Ngoài phạm vi: xem `CLAUDE.md` mục 1.

## Quyết định đã chốt

- Stack: Next.js + Neon Postgres + Drizzle trên Vercel.
- Giữ hàng khi CONFIRMED, trừ kho khi SHIPPED.
- PO nhận 1 lần với số thực nhận.
- UI tiếng Việt, giá USD.
- Không đăng nhập; chuyển vai trò Sales / Kho / Admin.

## Tiêu chí chấp nhận

| # | Tiêu chí | Step |
|---|---|---|
| AC1 | Seed tạo dữ liệu đủ mọi trạng thái đơn bán, đơn nhập, 2 kênh; `on_hand = SUM(ledger)`; `reserved` = tổng đơn CONFIRMED | 2 |
| AC2 | Reset đưa dữ liệu về đúng trạng thái seed, chỉ chạy khi `DEMO_MODE=true` | 2 |
| AC3 | DB chặn âm kho, giữ quá tồn, trùng đơn sàn, số lượng <= 0 | 2 |
| AC4 | Quy đổi UoM đúng hai chiều | 2 |
| AC5 | Xác nhận đơn: đủ hàng thì giữ hàng + sinh invoice; thiếu thì báo từng dòng và không đổi gì | 3 |
| AC6 | Xuất kho trừ on hand, nhả reserved, ghi ledger; bấm 2 lần không trừ trùng | 3 |
| AC7 | Huỷ đơn CONFIRMED nhả hàng và VOID invoice; không huỷ được đơn SHIPPED | 3 |
| AC8 | Nhập đơn sàn: vào CONFIRMED nếu đủ hàng, chặn trùng mã đơn sàn | 3 |
| AC9 | Nhận PO cộng on hand theo số thực nhận, ghi ledger; không nhận 2 lần | 4 |
| AC10 | Điều chỉnh / hàng huỷ ghi ledger, không làm on hand < reserved | 4 |
| AC11 | Danh sách sắp hết hàng đúng công thức; tạo được PO đề xuất | 4 |
| AC12 | Invoice in được; mọi luồng đi trọn trên UI | 5 |
