import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DomainError } from "@/domain/errors";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { resetDemoData } from "@/server/services/demo.service";
import { adjustStock, listLowStock, listStock } from "@/server/services/inventory.service";
import {
  cancelPurchaseOrder,
  createPurchaseOrder,
  createSuggestedPurchaseOrder,
  getPurchaseOrder,
  placePurchaseOrder,
  receivePurchaseOrder,
} from "@/server/services/purchase.service";
import { assertInventoryInvariants, inventorySnapshot, productBySku, stockOf } from "./helpers";
import { createTestDb } from "./test-db";

let db: Db;
let supplierId: number;

beforeAll(async () => {
  process.env.DEMO_MODE = "true";
  db = await createTestDb();
});

beforeEach(async () => {
  await resetDemoData(db);
  const [sup] = await db.select().from(s.suppliers).where(eq(s.suppliers.code, "S-001"));
  supplierId = sup.id;
});

afterEach(async () => {
  await assertInventoryInvariants(db);
});

async function poByNo(poNo: string) {
  const [po] = await db.select().from(s.purchaseOrders).where(eq(s.purchaseOrders.poNo, poNo));
  return po;
}

async function receiptMovements(poId: number) {
  const rows = await db.select().from(s.stockMovements).where(eq(s.stockMovements.refId, poId));
  return rows.filter((m) => m.refType === "PURCHASE_ORDER");
}

describe("đơn nhập hàng", () => {
  it("T-PO-1: tạo PO nháp rồi đặt hàng không đổi kho", async () => {
    const snap = await inventorySnapshot(db);
    const p = await productBySku(db, "LNS246");
    const { id, poNo } = await createPurchaseOrder(db, {
      supplierId,
      lines: [{ productId: p.id, uom: "CARTON", qty: 5, unitCostCents: 3000, palletCount: 1 }],
    });
    expect(poNo).toBe("PO-000004");
    let { po, items } = await getPurchaseOrder(db, id);
    expect(po.status).toBe("DRAFT");
    expect(items[0]).toMatchObject({ qtyOrdered: 5, factorSnapshot: 12, qtyReceived: null, palletCount: 1 });
    await placePurchaseOrder(db, id);
    ({ po, items } = await getPurchaseOrder(db, id));
    expect(po.status).toBe("ORDERED");
    expect(po.orderedAt).toBeInstanceOf(Date);
    expect(await inventorySnapshot(db)).toEqual(snap);
    await expect(createPurchaseOrder(db, { supplierId, lines: [] })).rejects.toThrow(DomainError);
    await expect(
      createPurchaseOrder(db, { supplierId, lines: [{ productId: p.id, uom: "PACK", qty: 1 }] }),
    ).rejects.toThrow(DomainError);
  });

  it("T-PO-2: nhận đủ PO-000002", async () => {
    const po = await poByNo("PO-000002"); // 5 thùng LNS_F2015 (x10)
    const before = await stockOf(db, "LNS_F2015");
    await receivePurchaseOrder(db, po.id);
    const after = await getPurchaseOrder(db, po.id);
    expect(after.po.status).toBe("RECEIVED");
    expect(after.po.receivedAt).toBeInstanceOf(Date);
    expect(after.items[0].qtyReceived).toBe(5);
    const st = await stockOf(db, "LNS_F2015");
    expect(st.onHand).toBe(before.onHand + 50);
    expect(st.reserved).toBe(before.reserved);
    const moves = await receiptMovements(po.id);
    expect(moves.map((m) => [m.type, m.qtyDelta, m.balanceAfter])).toEqual([["RECEIPT_IN", 50, st.onHand]]);
  });

  it("T-PO-3: nhận thiếu và nhận 0 một dòng", async () => {
    const a = await productBySku(db, "LNS246");
    const b = await productBySku(db, "LNS247");
    const { id } = await createPurchaseOrder(db, {
      supplierId,
      lines: [
        { productId: a.id, uom: "CARTON", qty: 10 },
        { productId: b.id, uom: "CARTON", qty: 4 },
      ],
    });
    await placePurchaseOrder(db, id);
    const { items } = await getPurchaseOrder(db, id);
    const beforeA = await stockOf(db, "LNS246");
    const beforeB = await stockOf(db, "LNS247");
    await receivePurchaseOrder(db, id, [
      { itemId: items[0].id, qtyReceived: 7 },
      { itemId: items[1].id, qtyReceived: 0 },
    ]);
    expect((await stockOf(db, "LNS246")).onHand).toBe(beforeA.onHand + 84);
    expect((await stockOf(db, "LNS247")).onHand).toBe(beforeB.onHand);
    const after = await getPurchaseOrder(db, id);
    expect(after.items.map((i) => i.qtyReceived)).toEqual([7, 0]);
    const moves = await receiptMovements(id);
    expect(moves.length).toBe(1);
    expect(moves[0].qtyDelta).toBe(84);
  });

  it("T-PO-4: không nhận 2 lần, không nhận PO DRAFT hoặc CANCELLED", async () => {
    const ordered = await poByNo("PO-000002");
    await receivePurchaseOrder(db, ordered.id);
    const snap = await inventorySnapshot(db);
    await expect(receivePurchaseOrder(db, ordered.id)).rejects.toThrow(DomainError);
    const draft = await poByNo("PO-000003");
    await expect(receivePurchaseOrder(db, draft.id)).rejects.toThrow(DomainError);
    await cancelPurchaseOrder(db, draft.id);
    await expect(receivePurchaseOrder(db, draft.id)).rejects.toThrow(DomainError);
    await expect(receivePurchaseOrder(db, 99999)).rejects.toThrow(DomainError);
    expect(await inventorySnapshot(db)).toEqual(snap);
  });

  it("T-PO-5: số nhận không hợp lệ", async () => {
    const po = await poByNo("PO-000002");
    const { items } = await getPurchaseOrder(db, po.id);
    const snap = await inventorySnapshot(db);
    for (const bad of [-1, 1.5]) {
      await expect(
        receivePurchaseOrder(db, po.id, [{ itemId: items[0].id, qtyReceived: bad }]),
      ).rejects.toThrow(DomainError);
    }
    // Nhận 0 toàn bộ: phải huỷ PO thay vì nhận
    await expect(
      receivePurchaseOrder(db, po.id, [{ itemId: items[0].id, qtyReceived: 0 }]),
    ).rejects.toThrow(DomainError);
    // Dòng không thuộc PO này
    await expect(receivePurchaseOrder(db, po.id, [{ itemId: 99999, qtyReceived: 1 }])).rejects.toThrow(DomainError);
    expect((await poByNo("PO-000002")).status).toBe("ORDERED");
    expect(await inventorySnapshot(db)).toEqual(snap);
  });

  it("T-PO-6: huỷ PO DRAFT/ORDERED được, RECEIVED thì không", async () => {
    const snap = await inventorySnapshot(db);
    const draft = await poByNo("PO-000003");
    const ordered = await poByNo("PO-000002");
    await cancelPurchaseOrder(db, draft.id);
    await cancelPurchaseOrder(db, ordered.id);
    expect((await poByNo("PO-000003")).status).toBe("CANCELLED");
    expect((await poByNo("PO-000002")).status).toBe("CANCELLED");
    const received = await poByNo("PO-000001");
    await expect(cancelPurchaseOrder(db, received.id)).rejects.toThrow(DomainError);
    expect((await poByNo("PO-000001")).status).toBe("RECEIVED");
    expect(await inventorySnapshot(db)).toEqual(snap);
  });
});

describe("điều chỉnh kho và hàng huỷ", () => {
  it("T-ADJ-1: điều chỉnh tăng, giảm có lý do", async () => {
    const p = await productBySku(db, "LNS246");
    const before = await stockOf(db, "LNS246");
    await adjustStock(db, { productId: p.id, type: "ADJUSTMENT", qtyDelta: 3, note: "Kiểm kê thừa" });
    await adjustStock(db, { productId: p.id, type: "ADJUSTMENT", qtyDelta: -5, note: "Kiểm kê thiếu" });
    const after = await stockOf(db, "LNS246");
    expect(after.onHand).toBe(before.onHand - 2);
    const moves = (await db.select().from(s.stockMovements).where(eq(s.stockMovements.productId, p.id)))
      .sort((a, b) => a.id - b.id)
      .slice(-2);
    expect(moves.map((m) => [m.type, m.qtyDelta, m.balanceAfter, m.note, m.refType])).toEqual([
      ["ADJUSTMENT", 3, before.onHand + 3, "Kiểm kê thừa", "MANUAL"],
      ["ADJUSTMENT", -5, before.onHand - 2, "Kiểm kê thiếu", "MANUAL"],
    ]);
  });

  it("T-ADJ-2: hàng huỷ", async () => {
    const p = await productBySku(db, "LNS233");
    const before = await stockOf(db, "LNS233");
    await adjustStock(db, { productId: p.id, type: "DAMAGE_OUT", qtyDelta: -4, note: "Hết hạn" });
    expect((await stockOf(db, "LNS233")).onHand).toBe(before.onHand - 4);
    const moves = await db.select().from(s.stockMovements).where(eq(s.stockMovements.productId, p.id));
    const last = moves.sort((a, b) => a.id - b.id).at(-1)!;
    expect([last.type, last.qtyDelta]).toEqual(["DAMAGE_OUT", -4]);
    // Hàng huỷ không thể là số dương
    await expect(
      adjustStock(db, { productId: p.id, type: "DAMAGE_OUT", qtyDelta: 4, note: "Sai dấu" }),
    ).rejects.toThrow(DomainError);
  });

  it("T-ADJ-3: từ chối điều chỉnh không hợp lệ", async () => {
    const p = await productBySku(db, "LNS_F2014"); // on hand 80, reserved 30
    const snap = await inventorySnapshot(db);
    const cases = [
      { qtyDelta: -51, note: "Làm on hand < reserved" },
      { qtyDelta: -81, note: "Âm kho" },
      { qtyDelta: 0, note: "Delta 0" },
      { qtyDelta: 1.5, note: "Số lẻ" },
      { qtyDelta: -1, note: "   " },
    ];
    for (const c of cases) {
      await expect(adjustStock(db, { productId: p.id, type: "ADJUSTMENT", ...c }), c.note).rejects.toThrow(DomainError);
    }
    await expect(
      adjustStock(db, { productId: 99999, type: "ADJUSTMENT", qtyDelta: 1, note: "Không có SKU" }),
    ).rejects.toThrow(DomainError);
    expect(await inventorySnapshot(db)).toEqual(snap);
    // Giảm đúng tới mức reserved thì được
    await adjustStock(db, { productId: p.id, type: "ADJUSTMENT", qtyDelta: -50, note: "Sát ngưỡng" });
    expect(await stockOf(db, "LNS_F2014")).toMatchObject({ onHand: 30, reserved: 30, available: 0 });
  });
});

describe("cảnh báo tồn thấp và PO đề xuất", () => {
  it("T-LOW-1: danh sách sắp hết sau seed, có cột đang về", async () => {
    const low = await listLowStock(db);
    expect(low.map((r) => [r.sku, r.available, r.incoming])).toEqual([
      ["LNS274", 40, 0],
      ["LNS_F2015", 30, 50],
    ]);
  });

  it("T-LOW-2: biên của ngưỡng", async () => {
    const p = await productBySku(db, "LNS246");
    const st = await stockOf(db, "LNS246");
    const isLow = async () => (await listStock(db)).find((r) => r.sku === "LNS246")!.isLow;
    await db.update(s.products).set({ reorderLevel: st.available }).where(eq(s.products.id, p.id));
    expect(await isLow()).toBe(true);
    await db.update(s.products).set({ reorderLevel: st.available - 1 }).where(eq(s.products.id, p.id));
    expect(await isLow()).toBe(false);
  });

  it("T-LOW-3: nhận hàng thì cờ tắt", async () => {
    const po = await poByNo("PO-000002");
    await receivePurchaseOrder(db, po.id);
    const low = await listLowStock(db);
    expect(low.map((r) => r.sku)).toEqual(["LNS274"]);
    const row = (await listStock(db)).find((r) => r.sku === "LNS_F2015")!;
    expect(row).toMatchObject({ isLow: false, incoming: 0, available: 80 });
  });

  it("T-LOW-4: tạo PO đề xuất", async () => {
    const snap = await inventorySnapshot(db);
    // Mặc định: các SKU sắp hết chưa có hàng đang về -> chỉ LNS274, 100 unit = 10 thùng
    const auto = await createSuggestedPurchaseOrder(db, { supplierId });
    let { po, items } = await getPurchaseOrder(db, auto.id);
    expect(po.status).toBe("DRAFT");
    const lns274 = await productBySku(db, "LNS274");
    expect(items.map((i) => [i.productId, i.uom, i.qtyOrdered])).toEqual([[lns274.id, "CARTON", 10]]);

    // Chọn tay SKU, làm tròn lên: 105 unit / 10 = 11 thùng
    const f2015 = await productBySku(db, "LNS_F2015");
    await db.update(s.products).set({ reorderQty: 105 }).where(eq(s.products.id, f2015.id));
    const manual = await createSuggestedPurchaseOrder(db, { supplierId, productIds: [f2015.id] });
    ({ po, items } = await getPurchaseOrder(db, manual.id));
    expect(items.map((i) => [i.productId, i.uom, i.qtyOrdered])).toEqual([[f2015.id, "CARTON", 11]]);

    // SKU không sắp hết thì không đề xuất
    const ok = await productBySku(db, "LNS246");
    await expect(createSuggestedPurchaseOrder(db, { supplierId, productIds: [ok.id] })).rejects.toThrow(DomainError);
    expect(await inventorySnapshot(db)).toEqual(snap);
  });
});
