import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { listStock } from "@/server/services/inventory.service";
import { resetDemoData } from "@/server/services/demo.service";
import { createTestDb } from "./test-db";

let db: Db;

async function snapshot(d: Db) {
  return {
    products: await d.select().from(s.products).orderBy(s.products.id),
    uoms: await d.select().from(s.productUoms).orderBy(s.productUoms.id),
    stock: await d.select().from(s.stockLevels).orderBy(s.stockLevels.productId),
    movements: await d.select().from(s.stockMovements).orderBy(s.stockMovements.id),
    orders: await d.select().from(s.salesOrders).orderBy(s.salesOrders.id),
    items: await d.select().from(s.salesOrderItems).orderBy(s.salesOrderItems.id),
    invoices: await d.select().from(s.invoices).orderBy(s.invoices.id),
    pos: await d.select().from(s.purchaseOrders).orderBy(s.purchaseOrders.id),
    poItems: await d.select().from(s.purchaseOrderItems).orderBy(s.purchaseOrderItems.id),
  };
}

beforeAll(async () => {
  process.env.DEMO_MODE = "true";
  db = await createTestDb();
  await resetDemoData(db);
});

describe("seed data", () => {
  it("có đủ dữ liệu cho các luồng UAT", async () => {
    const snap = await snapshot(db);
    expect(snap.products.length).toBe(13);
    expect(new Set(snap.orders.map((o) => o.status))).toEqual(
      new Set(["DRAFT", "CONFIRMED", "SHIPPED", "COMPLETED", "CANCELLED"]),
    );
    expect(new Set(snap.orders.map((o) => o.channel))).toEqual(new Set(["WHOLESALE", "ECOMMERCE"]));
    expect(new Set(snap.pos.map((p) => p.status))).toEqual(new Set(["DRAFT", "ORDERED", "RECEIVED"]));
  });

  it("on_hand = tổng ledger và = số dư dòng ledger cuối", async () => {
    const snap = await snapshot(db);
    for (const st of snap.stock) {
      const moves = snap.movements.filter((m) => m.productId === st.productId);
      expect(moves.reduce((a, m) => a + m.qtyDelta, 0)).toBe(st.onHand);
      const last = moves.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).at(-1)!;
      expect(last.balanceAfter).toBe(st.onHand);
    }
  });

  it("reserved = tổng qty_base của các đơn CONFIRMED", async () => {
    const snap = await snapshot(db);
    const confirmed = new Set(snap.orders.filter((o) => o.status === "CONFIRMED").map((o) => o.id));
    for (const st of snap.stock) {
      const expected = snap.items
        .filter((i) => confirmed.has(i.orderId) && i.productId === st.productId)
        .reduce((a, i) => a + i.qtyBase, 0);
      expect(st.reserved).toBe(expected);
    }
  });

  it("mỗi đơn đã xuất có đúng 1 dòng SALE_OUT cho mỗi dòng hàng", async () => {
    const snap = await snapshot(db);
    for (const o of snap.orders) {
      const outs = snap.movements.filter(
        (m) => m.refType === "SALES_ORDER" && m.refId === o.id && m.type === "SALE_OUT",
      );
      const items = snap.items.filter((i) => i.orderId === o.id);
      const shipped = o.status === "SHIPPED" || o.status === "COMPLETED";
      expect(outs.length).toBe(shipped ? items.length : 0);
      if (shipped) {
        expect(outs.reduce((a, m) => a - m.qtyDelta, 0)).toBe(items.reduce((a, i) => a + i.qtyBase, 0));
      }
    }
  });

  it("invoice khớp trạng thái và tổng tiền đơn", async () => {
    const snap = await snapshot(db);
    const expected = { CONFIRMED: "ISSUED", SHIPPED: "ISSUED", COMPLETED: "PAID" } as const;
    for (const o of snap.orders) {
      const inv = snap.invoices.filter((i) => i.orderId === o.id);
      const items = snap.items.filter((i) => i.orderId === o.id);
      expect(o.totalCents).toBe(items.reduce((a, i) => a + i.lineTotalCents, 0));
      if (o.status === "DRAFT") {
        expect(inv.length).toBe(0);
      } else if (o.status === "CANCELLED") {
        expect(inv.every((i) => i.status === "VOID")).toBe(true);
      } else {
        expect(inv.length).toBe(1);
        expect(inv[0].status).toBe(expected[o.status]);
        expect(inv[0].totalCents).toBe(o.totalCents);
      }
    }
  });

  it("có SKU sắp hết hàng và có đơn nháp vượt tồn để demo", async () => {
    const stock = await listStock(db);
    const low = stock.filter((r) => r.isLow).map((r) => r.sku);
    expect(low).toEqual(["LNS274", "LNS_F2015"]);
    const lns274 = stock.find((r) => r.sku === "LNS274")!;
    const [draftLine] = await db
      .select({ qtyBase: s.salesOrderItems.qtyBase })
      .from(s.salesOrderItems)
      .innerJoin(s.salesOrders, eq(s.salesOrders.id, s.salesOrderItems.orderId))
      .where(sql`${s.salesOrders.status} = 'DRAFT' AND ${s.salesOrderItems.productId} = ${lns274.productId}`);
    expect(draftLine.qtyBase).toBeGreaterThan(lns274.available);
  });

  it("reset cho ra dữ liệu giống hệt (tất định)", async () => {
    const before = await snapshot(db);
    await db.update(s.stockLevels).set({ onHand: 9999 });
    await resetDemoData(db);
    expect(await snapshot(db)).toEqual(before);
  });

  it("reset bị chặn khi không ở demo mode", async () => {
    process.env.DEMO_MODE = "false";
    await expect(resetDemoData(db)).rejects.toThrow(/DEMO_MODE/);
    process.env.DEMO_MODE = "true";
  });
});

describe("ràng buộc DB", () => {
  it("chặn âm kho và giữ hàng quá tồn", async () => {
    await expect(db.update(s.stockLevels).set({ onHand: -1 })).rejects.toThrow();
    await expect(
      db.update(s.stockLevels).set({ reserved: sql`${s.stockLevels.onHand} + 1` }),
    ).rejects.toThrow();
  });

  it("chặn nhập trùng đơn sàn", async () => {
    const [existing] = await db.select().from(s.salesOrders).where(eq(s.salesOrders.channel, "ECOMMERCE"));
    await expect(
      db.insert(s.salesOrders).values({
        orderNo: "SO-DUP",
        channel: "ECOMMERCE",
        platform: existing.platform,
        externalOrderId: existing.externalOrderId,
        customerId: existing.customerId,
      }),
    ).rejects.toThrow();
  });

  it("chặn đơn sàn thiếu mã đơn và dòng hàng số lượng <= 0", async () => {
    const [o] = await db.select().from(s.salesOrders).limit(1);
    await expect(
      db.insert(s.salesOrders).values({ orderNo: "SO-X", channel: "ECOMMERCE", customerId: o.customerId }),
    ).rejects.toThrow();
    const [item] = await db.select().from(s.salesOrderItems).limit(1);
    await expect(
      db.update(s.salesOrderItems).set({ qty: 0, qtyBase: 0, lineTotalCents: 0 }).where(eq(s.salesOrderItems.id, item.id)),
    ).rejects.toThrow();
  });
});
