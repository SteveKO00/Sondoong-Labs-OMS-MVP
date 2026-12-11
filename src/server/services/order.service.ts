import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { DomainError, InsufficientStockError, type Shortage } from "@/domain/errors";
import { lineTotalCents, sumCents } from "@/domain/money";
import { assertOrderTransition, type OrderStatus } from "@/domain/order-status";
import { toBaseQty, type Uom } from "@/domain/uom";
import { docNo } from "@/lib/doc-no";
import type { Db } from "../db/client";
import { runTx } from "../db/tx";
import { customers, invoices, products, productUoms, salesOrderItems, salesOrders, stockLevels } from "../db/schema";
import { releaseReservation, reserveStock, shipReservedStock } from "./inventory.service";
import { issueInvoice, markInvoicePaid, voidInvoice } from "./invoice.service";

export type OrderLineInput = { productId: number; uom: Uom; qty: number };

export type CreateOrderInput = {
  channel: "WHOLESALE" | "ECOMMERCE";
  customerId: number;
  platform?: string;
  externalOrderId?: string;
  shipTo?: string;
  billTo?: string;
  note?: string;
  lines: OrderLineInput[];
};

/** Dựng dòng hàng với snapshot sku, tên, giá, hệ số quy đổi tại thời điểm lên đơn. */
async function buildItems(tx: Db, lines: OrderLineInput[]) {
  if (lines.length === 0) throw new DomainError("Đơn hàng phải có ít nhất 1 dòng hàng.");
  const productIds = [...new Set(lines.map((l) => l.productId))];
  const productRows = await tx.select().from(products).where(inArray(products.id, productIds));
  const uomRows = await tx.select().from(productUoms).where(inArray(productUoms.productId, productIds));
  return lines.map((l) => {
    const product = productRows.find((p) => p.id === l.productId);
    if (!product) throw new DomainError("Sản phẩm không tồn tại.");
    if (!product.isActive) throw new DomainError(`Sản phẩm ${product.sku} đã ngừng kinh doanh.`);
    const uom = uomRows.find((u) => u.productId === l.productId && u.uom === l.uom);
    if (!uom) throw new DomainError(`Sản phẩm ${product.sku} không bán theo đơn vị ${l.uom}.`);
    return {
      productId: product.id,
      skuSnapshot: product.sku,
      nameSnapshot: product.name,
      uom: l.uom,
      qty: l.qty,
      factorSnapshot: uom.factorToBase,
      qtyBase: toBaseQty(l.qty, uom.factorToBase),
      unitPriceCents: uom.priceCents,
      lineTotalCents: lineTotalCents(l.qty, uom.priceCents),
    };
  });
}

async function createDraftInTx(tx: Db, input: CreateOrderInput) {
  const [customer] = await tx.select().from(customers).where(eq(customers.id, input.customerId));
  if (!customer) throw new DomainError("Khách hàng không tồn tại.");
  if (!customer.isActive) throw new DomainError(`Khách hàng ${customer.code} đã ngừng giao dịch.`);
  const items = await buildItems(tx, input.lines);
  const [row] = await tx
    .insert(salesOrders)
    .values({
      orderNo: `TMP-${crypto.randomUUID()}`,
      channel: input.channel,
      platform: input.platform,
      externalOrderId: input.externalOrderId,
      customerId: customer.id,
      status: "DRAFT",
      shipTo: input.shipTo ?? customer.address,
      billTo: input.billTo ?? customer.address,
      totalCents: sumCents(items.map((i) => i.lineTotalCents)),
      note: input.note,
    })
    .returning({ id: salesOrders.id });
  const orderNo = docNo("SO", row.id);
  await tx.update(salesOrders).set({ orderNo }).where(eq(salesOrders.id, row.id));
  await tx.insert(salesOrderItems).values(items.map((i) => ({ ...i, orderId: row.id })));
  return { id: row.id, orderNo };
}

export async function createDraftOrder(db: Db, input: CreateOrderInput) {
  return runTx(db, (tx) => createDraftInTx(tx, input));
}

/** Khoá đơn, kiểm tra state machine, rồi đổi trạng thái có điều kiện (chống bấm 2 lần). */
async function transition(
  tx: Db,
  orderId: number,
  next: OrderStatus,
  stamp: Partial<typeof salesOrders.$inferInsert>,
) {
  const [order] = await tx.select().from(salesOrders).where(eq(salesOrders.id, orderId)).for("update");
  if (!order) throw new DomainError("Đơn hàng không tồn tại.");
  assertOrderTransition(order.status, next);
  const updated = await tx
    .update(salesOrders)
    .set({ status: next, ...stamp })
    .where(and(eq(salesOrders.id, orderId), eq(salesOrders.status, order.status)))
    .returning({ id: salesOrders.id });
  if (updated.length !== 1) throw new DomainError("Đơn hàng vừa được người khác cập nhật, vui lòng tải lại.");
  const items = await tx
    .select({ productId: salesOrderItems.productId, qtyBase: salesOrderItems.qtyBase })
    .from(salesOrderItems)
    .where(eq(salesOrderItems.orderId, orderId))
    .orderBy(asc(salesOrderItems.id));
  return { order, items };
}

export async function updateDraftOrder(
  db: Db,
  orderId: number,
  input: { lines: OrderLineInput[]; note?: string },
): Promise<void> {
  await runTx(db, async (tx) => {
    const [order] = await tx.select().from(salesOrders).where(eq(salesOrders.id, orderId)).for("update");
    if (!order) throw new DomainError("Đơn hàng không tồn tại.");
    if (order.status !== "DRAFT") throw new DomainError("Chỉ đơn nháp mới sửa được.");
    const items = await buildItems(tx, input.lines);
    await tx.delete(salesOrderItems).where(eq(salesOrderItems.orderId, orderId));
    await tx.insert(salesOrderItems).values(items.map((i) => ({ ...i, orderId })));
    await tx
      .update(salesOrders)
      .set({ totalCents: sumCents(items.map((i) => i.lineTotalCents)), note: input.note ?? order.note })
      .where(eq(salesOrders.id, orderId));
  });
}

/** SKU đã ngừng kinh doanh không được xác nhận bán (đơn đã CONFIRMED trước đó vẫn xuất được). */
async function assertAllActive(tx: Db, productIds: number[]) {
  const rows = await tx
    .select({ sku: products.sku, isActive: products.isActive })
    .from(products)
    .where(inArray(products.id, [...new Set(productIds)]));
  const inactive = rows.filter((r) => !r.isActive).map((r) => r.sku);
  if (inactive.length > 0) {
    throw new DomainError(`Không xác nhận được: ${inactive.join(", ")} đã ngừng kinh doanh. Sửa đơn để bỏ dòng này.`);
  }
}

/** DRAFT -> CONFIRMED: giữ hàng và sinh invoice. Thiếu hàng thì rollback toàn bộ. */
export async function confirmOrder(db: Db, orderId: number): Promise<void> {
  await runTx(db, async (tx) => {
    const now = new Date();
    const { order, items } = await transition(tx, orderId, "CONFIRMED", { confirmedAt: now });
    await assertAllActive(tx, items.map((i) => i.productId));
    await reserveStock(tx, items);
    await issueInvoice(tx, orderId, order.totalCents, now);
  });
}

/** CONFIRMED -> SHIPPED: trừ kho, ghi ledger. */
export async function shipOrder(db: Db, orderId: number, createdBy?: string): Promise<void> {
  await runTx(db, async (tx) => {
    const { order, items } = await transition(tx, orderId, "SHIPPED", { shippedAt: new Date() });
    await shipReservedStock(tx, items, { orderId, orderNo: order.orderNo, createdBy });
  });
}

/** SHIPPED -> COMPLETED: đã thu tiền, invoice PAID. */
export async function completeOrder(db: Db, orderId: number): Promise<void> {
  await runTx(db, async (tx) => {
    const now = new Date();
    await transition(tx, orderId, "COMPLETED", { completedAt: now });
    await markInvoicePaid(tx, orderId, now);
  });
}

/** DRAFT/CONFIRMED -> CANCELLED: đơn CONFIRMED thì nhả hàng và VOID invoice. */
export async function cancelOrder(db: Db, orderId: number): Promise<void> {
  await runTx(db, async (tx) => {
    const { order, items } = await transition(tx, orderId, "CANCELLED", { cancelledAt: new Date() });
    if (order.status === "CONFIRMED") {
      await releaseReservation(tx, items);
      await voidInvoice(tx, orderId);
    }
  });
}

function isUniqueViolation(e: unknown): boolean {
  for (let cur = e as { code?: string; cause?: unknown } | undefined; cur; cur = cur.cause as typeof cur) {
    if (cur.code === "23505") return true;
  }
  return false;
}

export type ImportEcommerceInput = {
  platform: string;
  externalOrderId: string;
  buyerName: string;
  shipTo: string;
  billTo?: string;
  note?: string;
  lines: OrderLineInput[];
};

export type ImportEcommerceResult = {
  orderId: number;
  orderNo: string;
  status: "CONFIRMED" | "DRAFT";
  shortages: Shortage[];
};

/**
 * Nhập đơn sàn: sàn đã thu tiền nên xác nhận luôn nếu đủ hàng;
 * thiếu hàng thì giữ DRAFT và trả về danh sách thiếu.
 */
export async function importEcommerceOrder(db: Db, input: ImportEcommerceInput): Promise<ImportEcommerceResult> {
  const platform = input.platform.trim();
  const externalOrderId = input.externalOrderId.trim();
  if (!platform || !externalOrderId) throw new DomainError("Đơn sàn phải có tên sàn và mã đơn sàn.");
  if (!input.buyerName.trim()) throw new DomainError("Đơn sàn phải có tên người mua.");

  const duplicate = () => new DomainError(`Đơn ${platform} #${externalOrderId} đã tồn tại.`);
  const created = await runTx(db, async (tx) => {
    const dup = await tx
      .select({ orderNo: salesOrders.orderNo })
      .from(salesOrders)
      .where(and(eq(salesOrders.platform, platform), eq(salesOrders.externalOrderId, externalOrderId)));
    if (dup.length > 0) {
      throw new DomainError(`Đơn ${platform} #${externalOrderId} đã tồn tại (${dup[0].orderNo}).`);
    }
    const [buyer] = await tx
      .insert(customers)
      .values({
        code: `MB-${platform}-${externalOrderId}`,
        name: input.buyerName.trim(),
        type: "MARKETPLACE_BUYER",
        address: input.shipTo,
      })
      .returning({ id: customers.id });
    return createDraftInTx(tx, {
      channel: "ECOMMERCE",
      customerId: buyer.id,
      platform,
      externalOrderId,
      shipTo: input.shipTo,
      billTo: input.billTo ?? input.shipTo,
      note: input.note,
      lines: input.lines,
    });
    })
    .catch((e: unknown) => {
      // Hai request cùng mã đơn chạy đồng thời: ràng buộc UNIQUE của DB chặn request đến sau.
      if (isUniqueViolation(e)) throw duplicate();
      throw e;
    });

  try {
    await confirmOrder(db, created.id);
    return { orderId: created.id, orderNo: created.orderNo, status: "CONFIRMED", shortages: [] };
  } catch (e) {
    if (e instanceof InsufficientStockError) {
      return { orderId: created.id, orderNo: created.orderNo, status: "DRAFT", shortages: e.shortages };
    }
    throw e;
  }
}

export async function getOrder(db: Db, orderId: number) {
  const [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, orderId));
  if (!order) throw new DomainError("Đơn hàng không tồn tại.");
  const items = await db
    .select()
    .from(salesOrderItems)
    .where(eq(salesOrderItems.orderId, orderId))
    .orderBy(asc(salesOrderItems.id));
  const [invoice] = await db.select().from(invoices).where(eq(invoices.orderId, orderId));
  const [customer] = await db.select().from(customers).where(eq(customers.id, order.customerId));
  return { order, items, invoice: invoice ?? null, customer };
}

export async function listOrders(
  db: Db,
  filter: { status?: OrderStatus; channel?: "WHOLESALE" | "ECOMMERCE" } = {},
) {
  return db
    .select({
      id: salesOrders.id,
      orderNo: salesOrders.orderNo,
      channel: salesOrders.channel,
      platform: salesOrders.platform,
      externalOrderId: salesOrders.externalOrderId,
      status: salesOrders.status,
      totalCents: salesOrders.totalCents,
      createdAt: salesOrders.createdAt,
      customerName: customers.name,
    })
    .from(salesOrders)
    .innerJoin(customers, eq(customers.id, salesOrders.customerId))
    .where(
      and(
        filter.status ? eq(salesOrders.status, filter.status) : undefined,
        filter.channel ? eq(salesOrders.channel, filter.channel) : undefined,
      ),
    )
    .orderBy(desc(salesOrders.id));
}

export async function countOrdersByStatus(db: Db): Promise<Record<OrderStatus, number>> {
  const rows = await db
    .select({ status: salesOrders.status, n: sql<number>`count(*)`.mapWith(Number) })
    .from(salesOrders)
    .groupBy(salesOrders.status);
  const out: Record<OrderStatus, number> = { DRAFT: 0, CONFIRMED: 0, SHIPPED: 0, COMPLETED: 0, CANCELLED: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

/** Chỉ đọc: các SKU của đơn đang thiếu hàng so với tồn khả dụng hiện tại. */
export async function checkOrderAvailability(db: Db, orderId: number): Promise<Shortage[]> {
  const rows = await db
    .select({
      productId: salesOrderItems.productId,
      sku: products.sku,
      name: products.name,
      required: sql<number>`sum(${salesOrderItems.qtyBase})`.mapWith(Number),
      onHand: stockLevels.onHand,
      reserved: stockLevels.reserved,
    })
    .from(salesOrderItems)
    .innerJoin(products, eq(products.id, salesOrderItems.productId))
    .innerJoin(stockLevels, eq(stockLevels.productId, salesOrderItems.productId))
    .where(eq(salesOrderItems.orderId, orderId))
    .groupBy(salesOrderItems.productId, products.sku, products.name, stockLevels.onHand, stockLevels.reserved)
    .orderBy(asc(products.sku));
  return rows
    .map((r) => ({ productId: r.productId, sku: r.sku, name: r.name, required: r.required, available: r.onHand - r.reserved }))
    .filter((r) => r.required > r.available);
}
