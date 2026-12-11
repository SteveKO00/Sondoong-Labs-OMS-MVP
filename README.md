# OMS MVP 1.0

Order Management System cho doanh nghiệp bán sỉ thực phẩm (bài test Sondoong Labs). Kiến trúc và quy tắc code: `CLAUDE.md`. Chuẩn đầu ra: `docs/test-plan.md`. Tiến độ: `docs/status.md`.

## Chạy thử trên máy (không cần Neon, không cần cài Postgres)

1. `npm install`
2. `cp .env.example .env` (mặc định đã trỏ vào Postgres cục bộ)
3. Terminal 1: `npm run db:local` và để nguyên
4. Terminal 2: `npm run db:setup` (tạo bảng + seed), rồi `npm run dev`
5. Mở http://localhost:3000

Vai trò mặc định là Admin (làm được mọi thao tác). Đổi vai trò Sales / Kho ở góc trên bên phải. Nút "Reset dữ liệu demo" đưa mọi thứ về trạng thái ban đầu.

## Deploy Vercel + Neon

Import repo vào Vercel, đặt biến môi trường `DATABASE_URL` (connection string pooled của Neon) và `DEMO_MODE=true`. Chạy `npm run db:setup` một lần từ máy local với `DATABASE_URL` trỏ vào Neon.

## Kiểm tra

- `npm run verify`: typecheck, lint, test (PGlite, không cần database), build.
- Test trên Postgres thật, gồm test đồng thời: bật `npm run db:local`, rồi chạy `npm test` với biến `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres`.
- `npm run e2e`: kịch bản UAT trên trình duyệt. Cần app đang chạy (`BASE_URL`, mặc định http://localhost:3000) và Chrome hoặc Edge (`CHROME_PATH` nếu không tự tìm thấy). Kịch bản có bấm Reset dữ liệu demo.
