# Backlog (ngoài phạm vi task hiện tại)

- `npm audit` báo 4 lỗi mức moderate, đều từ `drizzle-kit` (devDependency, qua esbuild); không vào bundle production. Xem lại trước khi nộp.
- Ngày trong seed cố định từ 2026-12-01; nếu demo muộn hơn nhiều thì đổi mốc trong `seed-data.ts`.
- Nhận hàng: số thực nhận lớn bất thường (gõ nhầm 910 thay vì 9) hiện được chấp nhận không cảnh báo. Cân nhắc hỏi lại khi nhận vượt số đặt.
- Chưa có màn hình thêm khách sỉ và nhà cung cấp (đang dùng dữ liệu seed).
- Trang chi tiết đơn: khi có lỗi, thông báo nằm dưới nút làm hàng nút bị lệch.
- Các thao tác huỷ đơn, reset chưa có bước hỏi lại.
