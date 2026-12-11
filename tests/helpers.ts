import { eq } from "drizzle-orm";
import { expect } from "vitest";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";

export async function productBySku(db: Db, sku: string) {
  const [p] = await db.select().from(s.products).where(eq(s.products.sku, sku));
  if (!p) throw new Error(`Không có SKU ${sku}`);
  return p;
}

export async function stockOf(db: Db, sku: string) {
  const p = await productBySku(db, sku);
  const [st] = await db.select().from(s.stockLevels).where(eq(s.stockLevels.productId, p.id));
  return { productId: p.id, onHand: st.onHand, reserved: st.reserved, available: st.onHand - st.reserved };
}

export async function orderByNo(db: Db, orderNo: string) {
  const [o] = await db.select().from(s.salesOrders).where(eq(s.salesOrders.orderNo, orderNo));
  if (!o) throw new Error(`Không có đơn ${orderNo}`);
  return o;
}

export async function invoiceOf(db: Db, orderId: number) {
  const rows = await db.select().from(s.invoices).where(eq(s.invoices.orderId, orderId));
  return rows;
}

export async function movementsOfOrder(db: Db, orderId: number) {
  const rows = await db.select().from(s.stockMovements).where(eq(s.stockMovements.refId, orderId));
  return rows.filter((m) => m.refType === "SALES_ORDER");
}

/** Ảnh chụp phần dữ liệu kho + invoice, để khẳng định "không đổi gì". */
export async function inventorySnapshot(db: Db) {
  return {
    stock: await db
      .select({ productId: s.stockLevels.productId, onHand: s.stockLevels.onHand, reserved: s.stockLevels.reserved })
      .from(s.stockLevels)
      .orderBy(s.stockLevels.productId),
    movements: (await db.select().from(s.stockMovements)).length,
    invoices: await db.select().from(s.invoices).orderBy(s.invoices.id),
  };
}

/** T-INV-1: bất biến kho, gọi sau mỗi test. */
export async function assertInventoryInvariants(db: Db) {
  const stock = await db.select().from(s.stockLevels);
  const movements = await db.select().from(s.stockMovements).orderBy(s.stockMovements.id);
  const orders = await db.select().from(s.salesOrders);
  const items = await db.select().from(s.salesOrderItems);
  const confirmed = new Set(orders.filter((o) => o.status === "CONFIRMED").map((o) => o.id));
  for (const st of stock) {
    const moves = movements.filter((m) => m.productId === st.productId);
    expect(moves.reduce((a, m) => a + m.qtyDelta, 0), `ledger SKU#${st.productId}`).toBe(st.onHand);
    expect(moves.at(-1)?.balanceAfter ?? 0, `balance SKU#${st.productId}`).toBe(st.onHand);
    const expectedReserved = items
      .filter((i) => confirmed.has(i.orderId) && i.productId === st.productId)
      .reduce((a, i) => a + i.qtyBase, 0);
    expect(st.reserved, `reserved SKU#${st.productId}`).toBe(expectedReserved);
  }
}
