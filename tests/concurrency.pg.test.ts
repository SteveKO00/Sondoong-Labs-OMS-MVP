import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DomainError, InsufficientStockError } from "@/domain/errors";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { resetDemoData } from "@/server/services/demo.service";
import { adjustStock } from "@/server/services/inventory.service";
import { confirmOrder, createDraftOrder, importEcommerceOrder, shipOrder } from "@/server/services/order.service";
import { receivePurchaseOrder } from "@/server/services/purchase.service";
import { assertInventoryInvariants, orderByNo, productBySku, stockOf } from "./helpers";
import { createTestDb, hasRealPostgres } from "./test-db";

/**
 * Tranh chấp đồng thời giữa nhiều kết nối. Chỉ chạy với Postgres thật:
 *   TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres npm test
 */
describe.skipIf(!hasRealPostgres)("đồng thời trên Postgres thật", () => {
  let db: Db;
  let customerId: number;

  beforeAll(async () => {
    process.env.DEMO_MODE = "true";
    db = await createTestDb();
  });
  beforeEach(async () => {
    await resetDemoData(db);
    const [c] = await db.select().from(s.customers).where(eq(s.customers.code, "C-001"));
    customerId = c.id;
  });
  afterEach(async () => {
    await assertInventoryInvariants(db);
  });

  const outcome = (results: PromiseSettledResult<unknown>[]) => ({
    ok: results.filter((r) => r.status === "fulfilled").length,
    errors: results.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason),
  });

  it("T-CONC-1: 2 đơn cùng tranh hết tồn của 1 SKU, chỉ 1 đơn được xác nhận", async () => {
    const p = await productBySku(db, "LNS259");
    const st = await stockOf(db, "LNS259");
    const mk = () =>
      createDraftOrder(db, { channel: "WHOLESALE", customerId, lines: [{ productId: p.id, uom: "CARTON", qty: st.available / 12 }] });
    const [a, b] = [await mk(), await mk()];
    const { ok, errors } = outcome(await Promise.allSettled([confirmOrder(db, a.id), confirmOrder(db, b.id)]));
    expect(ok).toBe(1);
    expect(errors.length).toBe(1);
    expect(errors[0]).toBeInstanceOf(InsufficientStockError);
    expect(await stockOf(db, "LNS259")).toMatchObject({ reserved: st.available, available: 0 });
    expect((await db.select().from(s.invoices)).length).toBe(7);
  });

  it("T-CONC-2: bấm Xuất kho 5 lần cùng lúc, kho chỉ trừ 1 lần", async () => {
    const order = await orderByNo(db, "SO-000004");
    const before = await stockOf(db, "LNS_F2014");
    const { ok, errors } = outcome(await Promise.allSettled(Array.from({ length: 5 }, () => shipOrder(db, order.id))));
    expect(ok).toBe(1);
    expect(errors.every((e) => e instanceof DomainError)).toBe(true);
    expect(await stockOf(db, "LNS_F2014")).toMatchObject({ onHand: before.onHand - 30, reserved: 0 });
    const moves = await db.select().from(s.stockMovements).where(eq(s.stockMovements.refId, order.id));
    expect(moves.filter((m) => m.refType === "SALES_ORDER").length).toBe(2);
  });

  it("T-CONC-3: nhận cùng 1 đơn nhập 5 lần cùng lúc, kho chỉ cộng 1 lần", async () => {
    const [po] = await db.select().from(s.purchaseOrders).where(eq(s.purchaseOrders.poNo, "PO-000002"));
    const before = await stockOf(db, "LNS_F2015");
    const { ok, errors } = outcome(
      await Promise.allSettled(Array.from({ length: 5 }, () => receivePurchaseOrder(db, po.id))),
    );
    expect(ok).toBe(1);
    expect(errors.every((e) => e instanceof DomainError)).toBe(true);
    expect((await stockOf(db, "LNS_F2015")).onHand).toBe(before.onHand + 50);
  });

  it("T-CONC-4: 10 điều chỉnh đồng thời trên 1 SKU, ledger không lệch", async () => {
    const p = await productBySku(db, "LNS246");
    const before = await stockOf(db, "LNS246");
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        adjustStock(db, { productId: p.id, type: "ADJUSTMENT", qtyDelta: i % 2 === 0 ? -3 : 1, note: `Đồng thời ${i}` }),
      ),
    );
    expect(outcome(results).ok).toBe(10);
    expect((await stockOf(db, "LNS246")).onHand).toBe(before.onHand - 10);
    const moves = await db.select().from(s.stockMovements).where(eq(s.stockMovements.productId, p.id));
    const sorted = moves.sort((a, b) => a.id - b.id);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].balanceAfter).toBe(sorted[i - 1].balanceAfter + sorted[i].qtyDelta);
    }
  });

  it("T-CONC-5: nhập cùng 1 mã đơn sàn 2 lần cùng lúc, chỉ tạo 1 đơn", async () => {
    const p = await productBySku(db, "LNS301");
    const run = () =>
      importEcommerceOrder(db, {
        platform: "Walmart",
        externalOrderId: "WM-RACE-1",
        buyerName: "Race Buyer",
        shipTo: "1 Race St",
        lines: [{ productId: p.id, uom: "UNIT", qty: 1 }],
      });
    const { ok, errors } = outcome(await Promise.allSettled([run(), run()]));
    expect(ok).toBe(1);
    expect(errors[0]).toBeInstanceOf(DomainError);
    expect((errors[0] as Error).message).toMatch(/đã tồn tại/);
    const rows = await db.select().from(s.salesOrders).where(eq(s.salesOrders.externalOrderId, "WM-RACE-1"));
    expect(rows.length).toBe(1);
  });

  it("T-CONC-6: 2 đơn giữ chéo nhau 2 SKU theo thứ tự ngược, không deadlock", async () => {
    const a = await productBySku(db, "LNS246");
    const b = await productBySku(db, "LNS247");
    const orders = [];
    for (let i = 0; i < 6; i++) {
      const lines = [
        { productId: a.id, uom: "CARTON" as const, qty: 1 },
        { productId: b.id, uom: "CARTON" as const, qty: 1 },
      ];
      orders.push(await createDraftOrder(db, { channel: "WHOLESALE", customerId, lines: i % 2 ? lines.reverse() : lines }));
    }
    const { ok } = outcome(await Promise.allSettled(orders.map((o) => confirmOrder(db, o.id))));
    expect(ok).toBe(6);
  });
});
