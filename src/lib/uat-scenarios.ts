export type UatScenario = {
  id: string;
  title: string;
  role: string;
  start: { href: string; label: string };
  steps: string[];
  expected: string[];
};

/** Kịch bản để người dùng nghiệp vụ tự chạy UAT. Tương ứng U-1..U-13 trong docs/test-plan.md. */
export const UAT_SCENARIOS: UatScenario[] = [
  {
    id: "UAT-1",
    title: "Bán sỉ: từ đơn nháp đến thu tiền",
    role: "Sales → Kho → Sales",
    start: { href: "/orders/new", label: "Tạo đơn sỉ" },
    steps: [
      "Vai trò Sales: chọn khách Lotus Asian Market, thêm 3 thùng LNS246, bấm Lưu đơn nháp.",
      "Bấm Xác nhận đơn.",
      "Đổi vai trò sang Kho, mở lại đơn, bấm Xuất kho.",
      "Đổi vai trò về Sales, bấm Đã thu tiền, hoàn tất.",
    ],
    expected: [
      "Đơn nháp không làm đổi tồn kho và chưa có hoá đơn.",
      "Sau xác nhận: LNS246 có 36 lẻ ở cột Đang giữ, tồn thực không đổi, hoá đơn được sinh.",
      "Sau xuất kho: tồn thực giảm 36, Đang giữ về 0, sổ kho có dòng Xuất bán -36.",
      "Sau hoàn tất: hoá đơn chuyển Đã thanh toán.",
    ],
  },
  {
    id: "UAT-2",
    title: "Xác nhận đơn khi thiếu hàng",
    role: "Sales",
    start: { href: "/orders?status=DRAFT", label: "Đơn nháp" },
    steps: ["Mở đơn SO-000006.", "Bấm Xác nhận đơn."],
    expected: [
      "Trang đơn cảnh báo sẵn LNS274 thiếu 20 lẻ.",
      "Bấm xác nhận bị từ chối, nêu rõ SKU, số cần và số khả dụng; đơn vẫn là nháp, tồn kho không đổi.",
    ],
  },
  {
    id: "UAT-3",
    title: "Nhập đơn sàn TMĐT và chặn nhập trùng",
    role: "Sales",
    start: { href: "/orders/new?channel=ECOMMERCE", label: "Nhập đơn sàn" },
    steps: [
      "Nhập sàn Walmart, mã đơn bất kỳ (ví dụ WM-1001), tên người mua, địa chỉ; thêm 2 lẻ LNS301; bấm Nhập đơn sàn.",
      "Nhập lại một đơn khác với đúng mã đơn sàn đó.",
    ],
    expected: [
      "Lần 1: đơn vào thẳng Đã xác nhận, có hoá đơn, hàng được giữ.",
      "Lần 2: bị chặn với thông báo đơn đã tồn tại.",
    ],
  },
  {
    id: "UAT-4",
    title: "Huỷ đơn đã xác nhận",
    role: "Sales",
    start: { href: "/orders?status=CONFIRMED", label: "Đơn đã xác nhận" },
    steps: ["Mở đơn SO-000004.", "Bấm Huỷ đơn.", "Thử mở một đơn Đã xuất kho: không có nút Huỷ."],
    expected: ["Đơn chuyển Đã huỷ, hoá đơn chuyển Đã huỷ.", "Hàng đã giữ (30 lẻ LNS_F2014, 60 lẻ LNS269) được nhả lại."],
  },
  {
    id: "UAT-5",
    title: "Cảnh báo sắp hết hàng và nhập hàng bổ sung",
    role: "Kho",
    start: { href: "/", label: "Tổng quan" },
    steps: [
      "Ở bảng Sắp hết hàng: để nguyên lựa chọn, chọn nhà cung cấp, bấm Tạo đơn nhập đề xuất.",
      "Ở đơn nhập: bấm Đặt hàng.",
      "Sửa Số thực nhận thành 9 thùng (đặt 10), bấm Nhận hàng.",
    ],
    expected: [
      "LNS_F2015 không được chọn sẵn vì đã có hàng đang về.",
      "Sau đặt hàng: cột Đang về của LNS274 hiện 100, tồn chưa đổi.",
      "Sau nhận hàng: tồn LNS274 tăng 90, cờ Sắp hết tắt, sổ kho có dòng Nhập kho +90.",
    ],
  },
  {
    id: "UAT-6",
    title: "Kiểm kê và hàng huỷ",
    role: "Kho",
    start: { href: "/inventory", label: "Tồn kho" },
    steps: [
      "Mở một SKU, chọn Hàng huỷ, 3 lẻ, ghi lý do, bấm Ghi điều chỉnh.",
      "Thử ghi điều chỉnh không có lý do.",
      "Mở LNS301, thử giảm nhiều hơn số Khả dụng.",
    ],
    expected: [
      "Sổ kho có dòng Hàng huỷ -3 kèm lý do và người ghi.",
      "Thiếu lý do bị từ chối.",
      "Không cho giảm tồn xuống dưới số đang giữ cho đơn đã xác nhận.",
    ],
  },
  {
    id: "UAT-7",
    title: "Xem và in hoá đơn",
    role: "Sales",
    start: { href: "/invoices", label: "Hoá đơn" },
    steps: ["Mở một hoá đơn.", "Bấm In hoá đơn."],
    expected: ["Hoá đơn có người bán, Bill to, Ship to, mã đơn, dòng hàng, tổng tiền.", "Bản in không có menu và nút bấm."],
  },
  {
    id: "UAT-8",
    title: "Sản phẩm và bảng giá",
    role: "Admin",
    start: { href: "/products", label: "Sản phẩm" },
    steps: [
      "Mở LNS217, đổi giá thùng, lưu.",
      "Mở lại đơn SO-000001.",
      "Bấm Thêm sản phẩm, tạo một SKU mới.",
    ],
    expected: [
      "Bảng giá hiện giá mới; đơn cũ SO-000001 giữ nguyên giá đã chốt.",
      "Sản phẩm mới có tồn 0 và được gắn cờ Sắp hết.",
    ],
  },
  {
    id: "UAT-9",
    title: "Làm lại từ đầu",
    role: "Bất kỳ",
    start: { href: "/", label: "Tổng quan" },
    steps: ["Bấm Reset dữ liệu demo ở góc trên bên phải."],
    expected: ["Mọi dữ liệu về trạng thái ban đầu: 7 đơn bán, 3 đơn nhập, 2 SKU sắp hết."],
  },
  {
    id: "UAT-10",
    title: "Nhận hàng vượt số đặt",
    role: "Kho",
    start: { href: "/purchase-orders", label: "Đơn nhập" },
    steps: [
      "Vai trò Kho: mở đơn nhập PO-000002 (đã đặt).",
      "Nhập số thực nhận lớn hơn số đặt, bấm Nhận hàng.",
      "Tick Xác nhận nhận vượt số đặt, bấm Nhận hàng lại.",
    ],
    expected: [
      "Lần đầu bị chặn, báo SKU nhận bao nhiêu, đặt bao nhiêu; tồn kho không đổi.",
      "Lần sau nhận được, tồn thực cộng đúng số thực nhận, sổ kho có dòng Nhập kho.",
    ],
  },
  {
    id: "UAT-11",
    title: "Khách sỉ mới và xuất sổ kho",
    role: "Sales → Kho",
    start: { href: "/customers", label: "Khách sỉ" },
    steps: [
      "Vai trò Sales: thêm khách sỉ mới (mã, tên, địa chỉ), rồi tạo đơn nháp cho khách đó.",
      "Vai trò Kho: ở trang Tồn kho chọn khoảng ngày, bấm Xuất sổ kho.",
    ],
    expected: [
      "Khách mới xuất hiện trong bảng chọn khi lên đơn; Bill to / Ship to lấy theo địa chỉ khách.",
      "File CSV mở được bằng Excel, mỗi dòng là một biến động kho kèm số dư sau biến động.",
    ],
  },
];
