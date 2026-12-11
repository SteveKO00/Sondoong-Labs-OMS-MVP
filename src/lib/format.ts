const TZ = "Asia/Ho_Chi_Minh";
const dateFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(d: Date | null | undefined): string {
  return d ? dateFmt.format(d) : "—";
}

export function formatDateTime(d: Date | null | undefined): string {
  return d ? dateTimeFmt.format(d) : "—";
}

export const SELLER = {
  name: "LNS Wholesale (Demo)",
  address: "1 Demo Warehouse Rd, Houston, TX 77000",
  phone: "713-555-0100",
};

export const CHANNEL_LABEL = { WHOLESALE: "Bán sỉ", ECOMMERCE: "Sàn TMĐT" } as const;

export const MOVEMENT_LABEL = {
  OPENING: "Tồn đầu kỳ",
  RECEIPT_IN: "Nhập kho",
  SALE_OUT: "Xuất bán",
  ADJUSTMENT: "Điều chỉnh",
  DAMAGE_OUT: "Hàng huỷ",
} as const;

export const INVOICE_STATUS_LABEL = { ISSUED: "Chưa thanh toán", PAID: "Đã thanh toán", VOID: "Đã huỷ" } as const;
