import type { Uom } from "@/domain/uom";

/** Mốc thời gian cố định để seed tất định. */
const BASE_MS = Date.UTC(2026, 11, 1, 2, 0, 0);
export const day = (n: number, hours = 0): Date =>
  new Date(BASE_MS + n * 86_400_000 + hours * 3_600_000);

export type SeedProduct = {
  sku: string;
  name: string;
  nameVi: string;
  brand: string;
  specText: string;
  unitsPerCarton: number;
  unitsPerPack?: number;
  cartonPriceCents: number;
  unitPriceCents?: number;
  openingCartons: number;
  reorderLevel: number;
  reorderQty: number;
};

// Dựa trên catalogue mẫu của đề bài (giá theo thùng, USD).
export const SEED_PRODUCTS: SeedProduct[] = [
  { sku: "LNS217", name: "Cooling Herbal Tea", nameVi: "Nước mát Sài Gòn", brand: "Color Man", specText: "320ML x 24", unitsPerCarton: 24, unitsPerPack: 6, cartonPriceCents: 2400, openingCartons: 40, reorderLevel: 240, reorderQty: 960 },
  { sku: "LNS233", name: "Hillway Okinawa Milk Tea Fresh Pearl Cup", nameVi: "Trà sữa trân châu tươi Hillway", brand: "Hillway", specText: "70GR x 48", unitsPerCarton: 48, cartonPriceCents: 8112, openingCartons: 12, reorderLevel: 144, reorderQty: 480 },
  { sku: "LNS_F2003", name: "Ginger & Cordyceps Tea", nameVi: "Trà cốm gừng đông trùng hạ thảo", brand: "Hoang Linh Biotech", specText: "20 sticks x 35", unitsPerCarton: 35, cartonPriceCents: 19915, openingCartons: 6, reorderLevel: 70, reorderQty: 175 },
  { sku: "LNS_F2014", name: "Jujube & Ginseng Extract Stick (30 sticks)", nameVi: "Hồng sâm linh chi táo đỏ Hàn Quốc 30 gói", brand: "Jayon Tree", specText: "30 sticks x 10", unitsPerCarton: 10, cartonPriceCents: 25290, openingCartons: 8, reorderLevel: 30, reorderQty: 50 },
  { sku: "LNS_F2015", name: "Jujube & Ginseng Extract Stick (12 sticks)", nameVi: "Hồng sâm linh chi táo đỏ Hàn Quốc 12 gói", brand: "Jayon Tree", specText: "12 sticks x 10", unitsPerCarton: 10, cartonPriceCents: 11690, openingCartons: 3, reorderLevel: 30, reorderQty: 50 },
  { sku: "LNS269", name: "Collagen Jujube Jelly Stick (15 sticks)", nameVi: "Thạch collagen táo đỏ", brand: "Jayon Tree", specText: "15 sticks x 30", unitsPerCarton: 30, cartonPriceCents: 28470, openingCartons: 5, reorderLevel: 60, reorderQty: 150 },
  { sku: "LNS259", name: "Meizan Macaroni Long Tube", nameVi: "Nui thẳng cao cấp Meizan 400g", brand: "Meizan", specText: "400GR x 12", unitsPerCarton: 12, cartonPriceCents: 3588, openingCartons: 30, reorderLevel: 120, reorderQty: 360 },
  { sku: "LNS260", name: "Meizan Rice Vermicelli", nameVi: "Bún tươi Meizan 300g", brand: "Meizan", specText: "300GR x 24", unitsPerCarton: 24, cartonPriceCents: 5256, openingCartons: 20, reorderLevel: 240, reorderQty: 480 },
  { sku: "LNS264", name: "Meizan Thin Round Egg Noodle", nameVi: "Mì trứng cao cấp sợi nhỏ 500g", brand: "Meizan", specText: "500GR x 12", unitsPerCarton: 12, cartonPriceCents: 3588, openingCartons: 25, reorderLevel: 120, reorderQty: 240 },
  { sku: "LNS274", name: "Meizan Tempura Crispy Frying Mix 1KG", nameVi: "Bột chiên giòn Meizan 1kg", brand: "Meizan", specText: "1KG x 10", unitsPerCarton: 10, cartonPriceCents: 3690, openingCartons: 4, reorderLevel: 50, reorderQty: 100 },
  { sku: "LNS246", name: "Sriracha Chilli Sauce 830G", nameVi: "Tương ớt Nam Dương Sriracha 830g", brand: "Nam Duong", specText: "29.27 OZ x 12", unitsPerCarton: 12, cartonPriceCents: 4788, openingCartons: 18, reorderLevel: 96, reorderQty: 240 },
  { sku: "LNS247", name: "Sriracha Chilli Sauce 480G", nameVi: "Tương ớt Nam Dương Sriracha 480g", brand: "Nam Duong", specText: "16.93 OZ x 12", unitsPerCarton: 12, cartonPriceCents: 2988, openingCartons: 22, reorderLevel: 96, reorderQty: 240 },
  { sku: "LNS301", name: "Oatmeal Mini Bite 250GR", nameVi: "Bánh yến mạch mini 250g", brand: "Richy", specText: "250GR x 20", unitsPerCarton: 20, cartonPriceCents: 9900, unitPriceCents: 711, openingCartons: 10, reorderLevel: 60, reorderQty: 200 },
];

export const SEED_CUSTOMERS = [
  { code: "C-001", name: "Lotus Asian Market", type: "WHOLESALE", phone: "713-555-0101", address: "100 Example Blvd, Houston, TX 77000" },
  { code: "C-002", name: "Pho Bay Restaurant Group", type: "WHOLESALE", phone: "214-555-0102", address: "200 Sample St, Dallas, TX 75000" },
  { code: "C-003", name: "Golden Dragon Grocery", type: "WHOLESALE", phone: "512-555-0103", address: "300 Demo Ave, Austin, TX 73300" },
  { code: "C-101", name: "Jamie Carter", type: "MARKETPLACE_BUYER", phone: null, address: "12 Test Dr, Houston, TX 77000" },
  { code: "C-102", name: "Morgan Reyes", type: "MARKETPLACE_BUYER", phone: null, address: "34 Mock Ln, Plano, TX 75000" },
] as const;

export const SEED_SUPPLIERS = [
  { code: "S-001", name: "Meizan Foods Export", contact: "export@meizan.example" },
  { code: "S-002", name: "Jayon Tree Korea", contact: "sales@jayontree.example" },
];

type Line = { sku: string; uom: Uom; qty: number };

export type SeedOrder = {
  orderNo: string;
  channel: "WHOLESALE" | "ECOMMERCE";
  platform?: string;
  externalOrderId?: string;
  customerCode: string;
  status: "DRAFT" | "CONFIRMED" | "SHIPPED" | "COMPLETED" | "CANCELLED";
  createdAt: Date;
  confirmedAt?: Date;
  shippedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  note?: string;
  lines: Line[];
};

export type SeedPo = {
  poNo: string;
  supplierCode: string;
  status: "DRAFT" | "ORDERED" | "RECEIVED" | "CANCELLED";
  createdAt: Date;
  orderedAt?: Date;
  receivedAt?: Date;
  expectedDate?: Date;
  note?: string;
  lines: (Line & { qtyReceived?: number; palletCount?: number; unitCostCents: number })[];
};

export type SeedManualMovement = {
  sku: string;
  type: "ADJUSTMENT" | "DAMAGE_OUT";
  qtyDelta: number;
  note: string;
  at: Date;
};

export const SEED_ORDERS: SeedOrder[] = [
  {
    orderNo: "SO-000001", channel: "WHOLESALE", customerCode: "C-001", status: "COMPLETED",
    createdAt: day(2), confirmedAt: day(2, 1), shippedAt: day(3), completedAt: day(5),
    lines: [
      { sku: "LNS217", uom: "CARTON", qty: 10 },
      { sku: "LNS259", uom: "CARTON", qty: 5 },
      { sku: "LNS246", uom: "CARTON", qty: 4 },
    ],
  },
  {
    orderNo: "SO-000002", channel: "ECOMMERCE", platform: "Walmart", externalOrderId: "200013700000001",
    customerCode: "C-101", status: "SHIPPED",
    createdAt: day(3), confirmedAt: day(3), shippedAt: day(4),
    lines: [{ sku: "LNS301", uom: "UNIT", qty: 1 }],
  },
  {
    orderNo: "SO-000003", channel: "WHOLESALE", customerCode: "C-002", status: "SHIPPED",
    createdAt: day(5), confirmedAt: day(5, 2), shippedAt: day(6),
    lines: [
      { sku: "LNS260", uom: "CARTON", qty: 8 },
      { sku: "LNS247", uom: "CARTON", qty: 6 },
      { sku: "LNS217", uom: "PACK", qty: 4 },
    ],
  },
  {
    orderNo: "SO-000004", channel: "WHOLESALE", customerCode: "C-003", status: "CONFIRMED",
    createdAt: day(6), confirmedAt: day(6, 1),
    lines: [
      { sku: "LNS_F2014", uom: "CARTON", qty: 3 },
      { sku: "LNS269", uom: "CARTON", qty: 2 },
    ],
  },
  {
    orderNo: "SO-000005", channel: "ECOMMERCE", platform: "Walmart", externalOrderId: "200013700000002",
    customerCode: "C-102", status: "CONFIRMED",
    createdAt: day(6, 3), confirmedAt: day(6, 3),
    lines: [
      { sku: "LNS301", uom: "UNIT", qty: 2 },
      { sku: "LNS247", uom: "UNIT", qty: 1 },
    ],
  },
  {
    // Cố ý vượt tồn LNS274 để UAT thử luồng "thiếu hàng" khi xác nhận.
    orderNo: "SO-000006", channel: "WHOLESALE", customerCode: "C-001", status: "DRAFT",
    createdAt: day(7), note: "Đơn nháp, LNS274 đang thiếu hàng",
    lines: [
      { sku: "LNS274", uom: "CARTON", qty: 6 },
      { sku: "LNS264", uom: "CARTON", qty: 5 },
    ],
  },
  {
    orderNo: "SO-000007", channel: "WHOLESALE", customerCode: "C-002", status: "CANCELLED",
    createdAt: day(7), confirmedAt: day(7, 1), cancelledAt: day(7, 4), note: "Khách huỷ sau khi xác nhận",
    lines: [{ sku: "LNS233", uom: "CARTON", qty: 2 }],
  },
];

export const SEED_POS: SeedPo[] = [
  {
    poNo: "PO-000001", supplierCode: "S-001", status: "RECEIVED",
    createdAt: day(0, 5), orderedAt: day(0, 6), receivedAt: day(1), expectedDate: day(1),
    note: "Nhận thiếu 1 thùng LNS264",
    lines: [
      { sku: "LNS259", uom: "CARTON", qty: 10, qtyReceived: 10, palletCount: 1, unitCostCents: 2400 },
      { sku: "LNS264", uom: "CARTON", qty: 10, qtyReceived: 9, palletCount: 1, unitCostCents: 2400 },
    ],
  },
  {
    poNo: "PO-000002", supplierCode: "S-002", status: "ORDERED",
    createdAt: day(7), orderedAt: day(7, 2), expectedDate: day(12),
    lines: [{ sku: "LNS_F2015", uom: "CARTON", qty: 5, unitCostCents: 8200 }],
  },
  {
    poNo: "PO-000003", supplierCode: "S-001", status: "DRAFT",
    createdAt: day(8),
    lines: [{ sku: "LNS274", uom: "CARTON", qty: 10, unitCostCents: 2500 }],
  },
];

export const SEED_MANUAL_MOVEMENTS: SeedManualMovement[] = [
  { sku: "LNS233", type: "DAMAGE_OUT", qtyDelta: -5, note: "Hàng móp, huỷ", at: day(4, 2) },
  { sku: "LNS246", type: "ADJUSTMENT", qtyDelta: 2, note: "Kiểm kê thừa 2 chai", at: day(5, 5) },
];
