import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DomainError, InsufficientStockError } from "@/domain/errors";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { resetDemoData } from "@/server/services/demo.service";
import { listStock } from "@/server/services/inventory.service";
import {
  cancelOrder,
  completeOrder,
  confirmOrder,
  createDraftOrder,
  getOrder,
  importEcommerceOrder,
  shipOrder,
  updateDraftOrder,
} from "@/server/services/order.service";
import {
  assertInventoryInvariants,
  inventorySnapshot,
  invoiceOf,
  movementsOfOrder,
  orderByNo,
  productBySku,
  stockOf,
} from "./helpers";
import { createTestDb } from "./test-db";

let db: Db;
let wholesaleCustomerId: number;

beforeAll(async () => {
  process.env.DEMO_MODE = "true";
  db = await createTestDb();
});

beforeEach(async () => {
  await resetDemoData(db);
  const [c] = await db.select().from(s.customers).where(eq(s.customers.code, "C-001"));
  wholesaleCustomerId = c.id;
});

// T-INV-1
afterEach(async () => {
  await assertInventoryInvariants(db);
});

async function draft(lines: { sku: string; uom: "UNIT" | "PACK" | "CARTON"; qty: number }[]) {
  const resolved = [];
  for (const l of lines) {
    resolved.push({ productId: (await productBySku(db, l.sku)).id, uom: l.uom, qty: l.qty });
  }
  return createDraftOrder(db, { channel: "WHOLESALE", customerId: wholesaleCustomerId, lines: resolved });
}

describe("tạo và sửa đơn nháp", () => {
  it("T-ORD-1: tạo đơn sỉ nhiều dòng, nhiều UoM", async () => {
    const before = await inventorySnapshot(db);
    const { id, orderNo } = await draft([
      { sku: "LNS217", uom: "CARTON", qty: 2 },
      { sku: "LNS217", uom: "PACK", qty: 3 },
      { sku: "LNS301", uom: "UNIT", qty: 5 },
    ]);
    expect(orderNo).toBe("SO-000008");
    const { order, items, invoice } = await getOrder(db, id);
    expect(order.status).toBe("DRAFT");
    expect(items.map((i) => [i.skuSnapshot, i.uom, i.qtyBase, i.unitPriceCents, i.lineTotalCents])).toEqual([
      ["LNS217", "CARTON", 48, 2400, 4800],
      ["LNS217", "PACK", 18, 660, 1980],
      ["LNS301", "UNIT", 5, 711, 3555],
    ]);
    expect(order.totalCents).toBe(4800 + 1980 + 3555);
    expect(invoice).toBeNull();
    expect(await inventorySnapshot(db)).toEqual(before);
  });

  it("T-ORD-2: từ chối đơn rỗng, SKU ngừng bán, UoM không có", async () => {
    const count = async () => (await db.select().from(s.salesOrders)).length;
    const n = await count();
    await expect(draft([])).rejects.toThrow(DomainError);
    // LNS259 không có đơn vị PACK
    await expect(draft([{ sku: "LNS259", uom: "PACK", qty: 1 }])).rejects.toThrow(DomainError);
    await expect(draft([{ sku: "LNS259", uom: "CARTON", qty: 0 }])).rejects.toThrow(DomainError);
    const p = await productBySku(db, "LNS259");
    await db.update(s.products).set({ isActive: false }).where(eq(s.products.id, p.id));
    await expect(draft([{ sku: "LNS259", uom: "CARTON", qty: 1 }])).rejects.toThrow(DomainError);
    expect(await count()).toBe(n);
  });

  it("T-ORD-3: chỉ đơn DRAFT sửa được", async () => {
    const { id } = await draft([{ sku: "LNS259", uom: "CARTON", qty: 1 }]);
    const p = await productBySku(db, "LNS246");
    await updateDraftOrder(db, id, { lines: [{ productId: p.id, uom: "CARTON", qty: 2 }] });
    const after = await getOrder(db, id);
    expect(after.items.length).toBe(1);
    expect(after.items[0].skuSnapshot).toBe("LNS246");
    expect(after.order.totalCents).toBe(2 * 4788);

    const confirmed = await orderByNo(db, "SO-000004");
    await expect(
      updateDraftOrder(db, confirmed.id, { lines: [{ productId: p.id, uom: "CARTON", qty: 1 }] }),
    ).rejects.toThrow(DomainError);
    expect((await getOrder(db, confirmed.id)).items.length).toBe(2);
  });

  it("T-ORD-4: đổi giá sau khi tạo đơn không ảnh hưởng đơn và invoice", async () => {
    const { id } = await draft([{ sku: "LNS246", uom: "CARTON", qty: 2 }]);
    await db.update(s.productUoms).set({ priceCents: 9999 });
    await confirmOrder(db, id);
    const { order, items, invoice } = await getOrder(db, id);
    expect(items[0].unitPriceCents).toBe(4788);
    expect(order.totalCents).toBe(9576);
    expect(invoice!.totalCents).toBe(9576);
  });
});

describe("xác nhận đơn", () => {
  it("T-CONF-1: đủ hàng thì giữ hàng và sinh invoice", async () => {
    const before = await stockOf(db, "LNS246");
    const snap = await inventorySnapshot(db);
    const { id } = await draft([{ sku: "LNS246", uom: "CARTON", qty: 3 }]);
    await confirmOrder(db, id);
    const { order, invoice } = await getOrder(db, id);
    expect(order.status).toBe("CONFIRMED");
    expect(order.confirmedAt).toBeInstanceOf(Date);
    const after = await stockOf(db, "LNS246");
    expect(after.reserved).toBe(before.reserved + 36);
    expect(after.onHand).toBe(before.onHand);
    expect((await inventorySnapshot(db)).movements).toBe(snap.movements);
    expect(invoice).toMatchObject({ status: "ISSUED", totalCents: order.totalCents, invoiceNo: "INV-000007" });
  });

  it("T-CONF-2: thiếu hàng thì báo từng dòng và không đổi gì", async () => {
    const order = await orderByNo(db, "SO-000006");
    const before = await inventorySnapshot(db);
    const err = await confirmOrder(db, order.id).catch((e) => e);
    expect(err).toBeInstanceOf(InsufficientStockError);
    expect((err as InsufficientStockError).shortages).toEqual([
      expect.objectContaining({ sku: "LNS274", required: 60, available: 40 }),
    ]);
    expect((err as Error).message).toMatch(/LNS274/);
    expect((await orderByNo(db, "SO-000006")).status).toBe("DRAFT");
    expect(await inventorySnapshot(db)).toEqual(before);
  });

  it("T-CONF-3: hai dòng cùng SKU cộng lại vượt tồn", async () => {
    // LNS_F2015 khả dụng 30 = 3 thùng
    const { id } = await draft([
      { sku: "LNS_F2015", uom: "CARTON", qty: 2 },
      { sku: "LNS_F2015", uom: "UNIT", qty: 11 },
    ]);
    const before = await inventorySnapshot(db);
    const err = await confirmOrder(db, id).catch((e) => e);
    expect(err).toBeInstanceOf(InsufficientStockError);
    expect(err.shortages).toEqual([expect.objectContaining({ sku: "LNS_F2015", required: 31, available: 30 })]);
    expect(await inventorySnapshot(db)).toEqual(before);
  });

  it("T-CONF-4: xác nhận đúng bằng số khả dụng", async () => {
    const st = await stockOf(db, "LNS259");
    expect(st.available % 12).toBe(0);
    const { id } = await draft([{ sku: "LNS259", uom: "CARTON", qty: st.available / 12 }]);
    await confirmOrder(db, id);
    const row = (await listStock(db)).find((r) => r.sku === "LNS259")!;
    expect(row.available).toBe(0);
    expect(row.isLow).toBe(true);
  });

  it("T-CONF-5: xác nhận 2 lần chỉ có hiệu lực 1 lần", async () => {
    const { id } = await draft([{ sku: "LNS246", uom: "CARTON", qty: 1 }]);
    const before = await stockOf(db, "LNS246");
    await confirmOrder(db, id);
    await expect(confirmOrder(db, id)).rejects.toThrow(DomainError);
    expect((await stockOf(db, "LNS246")).reserved).toBe(before.reserved + 12);
    expect((await invoiceOf(db, id)).length).toBe(1);
  });
});

describe("xuất kho và hoàn tất", () => {
  it("T-SHIP-1: xuất kho đơn CONFIRMED", async () => {
    const order = await orderByNo(db, "SO-000004"); // 3 thùng LNS_F2014 (30), 2 thùng LNS269 (60)
    const b1 = await stockOf(db, "LNS_F2014");
    const b2 = await stockOf(db, "LNS269");
    await shipOrder(db, order.id);
    const after = await getOrder(db, order.id);
    expect(after.order.status).toBe("SHIPPED");
    expect(after.order.shippedAt).toBeInstanceOf(Date);
    const a1 = await stockOf(db, "LNS_F2014");
    const a2 = await stockOf(db, "LNS269");
    expect([a1.onHand, a1.reserved]).toEqual([b1.onHand - 30, b1.reserved - 30]);
    expect([a2.onHand, a2.reserved]).toEqual([b2.onHand - 60, b2.reserved - 60]);
    const moves = await movementsOfOrder(db, order.id);
    expect(moves.map((m) => [m.type, m.qtyDelta, m.balanceAfter]).sort()).toEqual(
      [
        ["SALE_OUT", -30, a1.onHand],
        ["SALE_OUT", -60, a2.onHand],
      ].sort(),
    );
    expect(after.invoice!.status).toBe("ISSUED");
  });

  it("T-SHIP-2: không xuất 2 lần, không xuất đơn DRAFT", async () => {
    const order = await orderByNo(db, "SO-000004");
    await shipOrder(db, order.id);
    const snap = await inventorySnapshot(db);
    await expect(shipOrder(db, order.id)).rejects.toThrow(DomainError);
    const draftOrder = await orderByNo(db, "SO-000006");
    await expect(shipOrder(db, draftOrder.id)).rejects.toThrow(DomainError);
    expect(await inventorySnapshot(db)).toEqual(snap);
  });

  it("T-COMP-1: hoàn tất đơn SHIPPED thì invoice PAID", async () => {
    const order = await orderByNo(db, "SO-000003");
    const snap = await inventorySnapshot(db);
    await completeOrder(db, order.id);
    const after = await getOrder(db, order.id);
    expect(after.order.status).toBe("COMPLETED");
    expect(after.invoice!.status).toBe("PAID");
    expect(after.invoice!.paidAt).toBeInstanceOf(Date);
    const now = await inventorySnapshot(db);
    expect(now.stock).toEqual(snap.stock);
    expect(now.movements).toBe(snap.movements);
    const confirmed = await orderByNo(db, "SO-000004");
    await expect(completeOrder(db, confirmed.id)).rejects.toThrow(DomainError);
  });
});

describe("huỷ đơn", () => {
  it("T-CAN-1: huỷ đơn DRAFT", async () => {
    const order = await orderByNo(db, "SO-000006");
    const snap = await inventorySnapshot(db);
    await cancelOrder(db, order.id);
    const after = await getOrder(db, order.id);
    expect(after.order.status).toBe("CANCELLED");
    expect(after.order.cancelledAt).toBeInstanceOf(Date);
    expect(after.invoice).toBeNull();
    expect(await inventorySnapshot(db)).toEqual(snap);
  });

  it("T-CAN-2: huỷ đơn CONFIRMED nhả hàng và VOID invoice", async () => {
    const order = await orderByNo(db, "SO-000004");
    const b1 = await stockOf(db, "LNS_F2014");
    const snap = await inventorySnapshot(db);
    await cancelOrder(db, order.id);
    const after = await getOrder(db, order.id);
    expect(after.order.status).toBe("CANCELLED");
    expect(after.invoice!.status).toBe("VOID");
    const a1 = await stockOf(db, "LNS_F2014");
    expect([a1.onHand, a1.reserved]).toEqual([b1.onHand, b1.reserved - 30]);
    expect((await stockOf(db, "LNS269")).reserved).toBe(0);
    expect((await inventorySnapshot(db)).movements).toBe(snap.movements);
  });

  it("T-CAN-3: không huỷ được đơn SHIPPED, COMPLETED, CANCELLED", async () => {
    const snap = await inventorySnapshot(db);
    for (const no of ["SO-000002", "SO-000001", "SO-000007"]) {
      const order = await orderByNo(db, no);
      await expect(cancelOrder(db, order.id)).rejects.toThrow(DomainError);
      expect((await orderByNo(db, no)).status).toBe(order.status);
    }
    expect(await inventorySnapshot(db)).toEqual(snap);
  });

  it("đơn không tồn tại", async () => {
    await expect(confirmOrder(db, 99999)).rejects.toThrow(DomainError);
  });
});

describe("đơn sàn TMĐT", () => {
  const base = {
    platform: "Walmart",
    buyerName: "Test Buyer",
    shipTo: "1 Test St, Houston, TX",
    billTo: "1 Test St, Houston, TX",
  };

  it("T-ECO-1: đủ hàng thì vào thẳng CONFIRMED", async () => {
    const p = await productBySku(db, "LNS301");
    const before = await stockOf(db, "LNS301");
    const res = await importEcommerceOrder(db, {
      ...base,
      externalOrderId: "WM-1001",
      lines: [{ productId: p.id, uom: "UNIT", qty: 2 }],
    });
    expect(res.status).toBe("CONFIRMED");
    expect(res.shortages).toEqual([]);
    const { order, invoice } = await getOrder(db, res.orderId);
    expect(order).toMatchObject({ channel: "ECOMMERCE", platform: "Walmart", externalOrderId: "WM-1001", status: "CONFIRMED", shipTo: base.shipTo });
    expect(invoice!.status).toBe("ISSUED");
    expect(invoice!.totalCents).toBe(1422);
    expect((await stockOf(db, "LNS301")).reserved).toBe(before.reserved + 2);
  });

  it("T-ECO-2: thiếu hàng thì lưu DRAFT và trả danh sách thiếu", async () => {
    const p = await productBySku(db, "LNS274");
    const snap = await inventorySnapshot(db);
    const res = await importEcommerceOrder(db, {
      ...base,
      externalOrderId: "WM-1002",
      lines: [{ productId: p.id, uom: "UNIT", qty: 41 }],
    });
    expect(res.status).toBe("DRAFT");
    expect(res.shortages).toEqual([expect.objectContaining({ sku: "LNS274", required: 41, available: 40 })]);
    expect((await getOrder(db, res.orderId)).order.status).toBe("DRAFT");
    expect(await inventorySnapshot(db)).toEqual(snap);
  });

  it("T-ECO-3: chặn nhập trùng mã đơn sàn", async () => {
    const p = await productBySku(db, "LNS301");
    const n = (await db.select().from(s.salesOrders)).length;
    const snap = await inventorySnapshot(db);
    const err = await importEcommerceOrder(db, {
      ...base,
      externalOrderId: "200013700000001", // đã có trong seed
      lines: [{ productId: p.id, uom: "UNIT", qty: 1 }],
    }).catch((e) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect(err.message).toMatch(/đã tồn tại/);
    expect((await db.select().from(s.salesOrders)).length).toBe(n);
    expect(await inventorySnapshot(db)).toEqual(snap);
  });
});
