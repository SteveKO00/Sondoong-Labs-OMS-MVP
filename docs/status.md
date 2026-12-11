# Status

Cập nhật: 2026-12-11

- Đang làm: OMS MVP 1.0, UAT Gate theo `docs/test-plan.md` (73 test case, 14 kịch bản UAT, 12 kiểm tra Build & Live).
- Xong: dựng lại repo từ bản trước; 11 test mới; vá P0/P1 (khoá Reset, hỏi lại, nhận vượt, khách / NCC, xuất sổ kho CSV); CI. Gate local L1–L3 xanh (`docs/reports/step7-verify.md`).
- Đã deploy: https://sondoong-labs-oms-mvp.vercel.app (Vercel) + Neon project `sondoong-oms-mvp` (Singapore, Postgres 17), migrate + seed qua Neon, bất biến kho đã kiểm trên Neon.
- Tiếp theo: chạy L4 (`BASE_URL=<link live> npm run e2e`); điền link vào `docs/REPORT.md` và xuất PDF.
