import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const uomEnum = pgEnum("uom", ["UNIT", "PACK", "CARTON"]);
export const channelEnum = pgEnum("sales_channel", ["WHOLESALE", "ECOMMERCE"]);
export const orderStatusEnum = pgEnum("order_status", [
  "DRAFT",
  "CONFIRMED",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
]);
export const invoiceStatusEnum = pgEnum("invoice_status", ["ISSUED", "PAID", "VOID"]);
export const poStatusEnum = pgEnum("po_status", ["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"]);
export const movementTypeEnum = pgEnum("movement_type", [
  "OPENING",
  "RECEIPT_IN",
  "SALE_OUT",
  "ADJUSTMENT",
  "DAMAGE_OUT",
]);
export const refTypeEnum = pgEnum("ref_type", ["SALES_ORDER", "PURCHASE_ORDER", "MANUAL"]);
export const customerTypeEnum = pgEnum("customer_type", ["WHOLESALE", "MARKETPLACE_BUYER"]);

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const ts = () => timestamp({ withTimezone: true });
const createdAt = () => ts().notNull().defaultNow();

export const products = pgTable(
  "products",
  {
    id: id(),
    sku: text().notNull().unique(),
    name: text().notNull(),
    nameVi: text("name_vi"),
    brand: text(),
    specText: text("spec_text"),
    // Ngưỡng và số lượng gợi ý nhập, tính theo đơn vị cơ sở (UNIT).
    reorderLevel: integer("reorder_level").notNull().default(0),
    reorderQty: integer("reorder_qty").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [check("products_reorder_chk", sql`${t.reorderLevel} >= 0 AND ${t.reorderQty} >= 0`)],
);

export const productUoms = pgTable(
  "product_uoms",
  {
    id: id(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    uom: uomEnum().notNull(),
    factorToBase: integer("factor_to_base").notNull(),
    priceCents: integer("price_cents").notNull(),
  },
  (t) => [
    unique("product_uoms_product_uom_uq").on(t.productId, t.uom),
    check("product_uoms_factor_chk", sql`${t.factorToBase} > 0`),
    check("product_uoms_unit_factor_chk", sql`${t.uom} <> 'UNIT' OR ${t.factorToBase} = 1`),
    check("product_uoms_price_chk", sql`${t.priceCents} >= 0`),
  ],
);

export const stockLevels = pgTable(
  "stock_levels",
  {
    productId: integer("product_id")
      .primaryKey()
      .references(() => products.id),
    onHand: integer("on_hand").notNull().default(0),
    reserved: integer().notNull().default(0),
    updatedAt: ts().notNull().defaultNow(),
  },
  (t) => [
    check("stock_on_hand_chk", sql`${t.onHand} >= 0`),
    check("stock_reserved_chk", sql`${t.reserved} >= 0 AND ${t.reserved} <= ${t.onHand}`),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: movementTypeEnum().notNull(),
    qtyDelta: integer("qty_delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    refType: refTypeEnum("ref_type").notNull(),
    refId: integer("ref_id"),
    note: text(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [
    check("stock_movements_delta_chk", sql`${t.qtyDelta} <> 0`),
    check("stock_movements_balance_chk", sql`${t.balanceAfter} >= 0`),
  ],
);

export const customers = pgTable("customers", {
  id: id(),
  code: text().notNull().unique(),
  name: text().notNull(),
  type: customerTypeEnum().notNull(),
  phone: text(),
  address: text(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const salesOrders = pgTable(
  "sales_orders",
  {
    id: id(),
    orderNo: text("order_no").notNull().unique(),
    channel: channelEnum().notNull(),
    platform: text(),
    externalOrderId: text("external_order_id"),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    status: orderStatusEnum().notNull().default("DRAFT"),
    shipTo: text("ship_to"),
    billTo: text("bill_to"),
    totalCents: integer("total_cents").notNull().default(0),
    note: text(),
    createdAt: createdAt(),
    confirmedAt: ts(),
    shippedAt: ts(),
    completedAt: ts(),
    cancelledAt: ts(),
  },
  (t) => [
    unique("sales_orders_external_uq").on(t.platform, t.externalOrderId),
    check(
      "sales_orders_ecommerce_chk",
      sql`${t.channel} <> 'ECOMMERCE' OR (${t.platform} IS NOT NULL AND ${t.externalOrderId} IS NOT NULL)`,
    ),
    check("sales_orders_total_chk", sql`${t.totalCents} >= 0`),
  ],
);

export const salesOrderItems = pgTable(
  "sales_order_items",
  {
    id: id(),
    orderId: integer("order_id")
      .notNull()
      .references(() => salesOrders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    skuSnapshot: text("sku_snapshot").notNull(),
    nameSnapshot: text("name_snapshot").notNull(),
    uom: uomEnum().notNull(),
    qty: integer().notNull(),
    factorSnapshot: integer("factor_snapshot").notNull(),
    qtyBase: integer("qty_base").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
  },
  (t) => [
    check("so_items_qty_chk", sql`${t.qty} > 0`),
    check("so_items_qty_base_chk", sql`${t.qtyBase} = ${t.qty} * ${t.factorSnapshot}`),
    check("so_items_total_chk", sql`${t.lineTotalCents} = ${t.qty} * ${t.unitPriceCents}`),
  ],
);

export const invoices = pgTable("invoices", {
  id: id(),
  invoiceNo: text("invoice_no").notNull().unique(),
  orderId: integer("order_id")
    .notNull()
    .unique()
    .references(() => salesOrders.id),
  status: invoiceStatusEnum().notNull().default("ISSUED"),
  totalCents: integer("total_cents").notNull(),
  issuedAt: ts().notNull().defaultNow(),
  paidAt: ts(),
});

export const suppliers = pgTable("suppliers", {
  id: id(),
  code: text().notNull().unique(),
  name: text().notNull(),
  contact: text(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const purchaseOrders = pgTable("purchase_orders", {
  id: id(),
  poNo: text("po_no").notNull().unique(),
  supplierId: integer("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  status: poStatusEnum().notNull().default("DRAFT"),
  expectedDate: ts(),
  note: text(),
  createdAt: createdAt(),
  orderedAt: ts(),
  receivedAt: ts(),
  cancelledAt: ts(),
});

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    id: id(),
    poId: integer("po_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    uom: uomEnum().notNull(),
    qtyOrdered: integer("qty_ordered").notNull(),
    factorSnapshot: integer("factor_snapshot").notNull(),
    // null = chưa nhận; tính theo cùng uom với qty_ordered.
    qtyReceived: integer("qty_received"),
    unitCostCents: integer("unit_cost_cents").notNull().default(0),
    palletCount: integer("pallet_count"),
  },
  (t) => [
    check("po_items_qty_chk", sql`${t.qtyOrdered} > 0`),
    check("po_items_received_chk", sql`${t.qtyReceived} IS NULL OR ${t.qtyReceived} >= 0`),
    check("po_items_factor_chk", sql`${t.factorSnapshot} > 0`),
  ],
);
