/**
 * Test case mới của UAT Gate (docs/test-plan.md, duyệt 2026-12-11):
 * T-ECO-5, T-INVNO-1, T-PO-7, T-CAT-5, T-CAT-6, T-EXP-1, T-DEMO-4.
 * T-INV-1 chạy sau mỗi test.
 */
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DomainError } from "@/domain/errors";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import {
  createCustomer,
  createSupplier,
  listCustomers,
  listSuppliers,
  updateCustomer,
  updateSupplier,
  updateProduct,
} from "@/server/services/catalog.service";
import { resetDemoData } from "@/server/services/demo.service";
import { adjustStock, exportMovementsCsv } from "@/server/services/inventory.service";
import {
  cancelOrder,
  completeOrder,
  confirmOrder,
  createDraftOrder,
  importEcommerceOrder,
  shipOrder,
} from "@/server/services/order.service";
import {
  createPurchaseOrder,
  getPurchaseOrder,
  placePurchaseOrder,
  receivePurchaseOrder,
} from "@/server/services/purchase.service";
import { assertInventoryInvariants, inventorySnapshot, invoiceOf, productBySku, stockOf } from "./helpers";
import { createTestDb } from "./test-db";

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

async function line(sku: string, uom: "UNIT" | "PACK" | "CARTON", qty: number) {
  return { productId: (await productBySku(db, sku)).id, uom, qty };
}

async function dumpAll(d: Db) {
  return {
    products: await d.select().from(s.products).orderBy(s.products.id),
    uoms: await d.select().from(s.productUoms).orderBy(s.productUoms.id),
    stock: await d.select().from(s.stockLevels).orderBy(s.stockLevels.productId),
    movements: await d.select().from(s.stockMovements).orderBy(s.stockMovements.id),
    customers: await d.select().from(s.customers).orderBy(s.customers.id),
    suppliers: await d.select().from(s.suppliers).orderBy(s.suppliers.id),
    orders: await d.select().from(s.salesOrders).orderBy(s.salesOrders.id),
    items: await d.select().from(s.salesOrderItems).orderBy(s.salesOrderItems.id),
    invoices: await d.select().from(s.invoices).orderBy(s.invoices.id),
    pos: await d.select().from(s.purchaseOrders).orderBy(s.purchaseOrders.id),
    poItems: await d.select().from(s.purchaseOrderItems).orderBy(s.purchaseOrderItems.id),
  };
}

describe("nhóm A: đơn sàn và hoá đơn", () => {
  it("T-ECO-5: huỷ đơn sàn CONFIRMED thì nhả hàng, hoá đơn VOID, sổ kho không đổi", async () => {
    const before = await stockOf(db, "LNS217");
    const res = await importEcommerceOrder(db, {
      platform: "Walmart",
      externalOrderId: "WM-GATE-5",
      buyerName: "Test Buyer",
      shipTo: "1 Test St",
      lines: [await line("LNS217", "PACK", 2)],
    });
    expect(res.status).toBe("CONFIRMED");
    expect((await stockOf(db, "LNS217")).reserved).toBe(before.reserved + 12);
    const movesBefore = (await db.select().from(s.stockMovements)).length;

    await cancelOrder(db, res.orderId);

    const after = await stockOf(db, "LNS217");
    expect(after.reserved).toBe(before.reserved);
    expect(after.onHand).toBe(before.onHand);
    const inv = await invoiceOf(db, res.orderId);
    expect(inv).toHaveLength(1);
    expect(inv[0].status).toBe("VOID");
    expect((await db.select().from(s.stockMovements)).length).toBe(movesBefore);
  });

  it("T-INVNO-1: số hoá đơn đúng định dạng, duy nhất, 1 đơn tối đa 1 hoá đơn, tổng khớp dòng", async () => {
    const { id } = await createDraftOrder(db, {
      channel: "WHOLESALE",
      customerId,
      lines: [await line("LNS217", "CARTON", 1), await line("LNS259", "UNIT", 5)],
    });
    await confirmOrder(db, id);
    await shipOrder(db, id);
    await completeOrder(db, id);

    const invoices = await db.select().from(s.invoices);
    const nos = invoices.map((i) => i.invoiceNo);
    expect(new Set(nos).size).toBe(nos.length);
    for (const no of nos) expect(no).toMatch(/^INV-\d{6}$/);
    const orderIds = invoices.map((i) => i.orderId);
    expect(new Set(orderIds).size).toBe(orderIds.length);

    const orders = await db.select().from(s.salesOrders);
    const items = await db.select().from(s.salesOrderItems);
    for (const inv of invoices) {
      const order = orders.find((o) => o.id === inv.orderId)!;
      const lineSum = items.filter((i) => i.orderId === order.id).reduce((a, i) => a + i.lineTotalCents, 0);
      expect(inv.totalCents, inv.invoiceNo).toBe(lineSum);
      expect(order.totalCents, order.orderNo).toBe(lineSum);
    }
    const mine = invoices.find((i) => i.orderId === id)!;
    expect(mine.status).toBe("PAID");
    const uoms = await db.select().from(s.productUoms);
    const price = (sku: string, uom: string) =>
      uoms.find((u) => u.uom === uom && u.productId === products.find((p) => p.sku === sku)!.id)!.priceCents;
    const products = await db.select().from(s.products);
    expect(mine.totalCents).toBe(price("LNS217", "CARTON") + 5 * price("LNS259", "UNIT"));
  });
});

describe("nhóm B: nhận vượt, khách hàng / NCC, xuất sổ kho", () => {
  async function orderedPo(qty: number) {
    const [sup] = await db.select().from(s.suppliers).where(eq(s.suppliers.code, "S-001"));
    const po = await createPurchaseOrder(db, { supplierId: sup.id, lines: [await line("LNS274", "CARTON", qty)] });
    await placePurchaseOrder(db, po.id);
    const { items } = await getPurchaseOrder(db, po.id);
    return { poId: po.id, itemId: items[0].id };
  }

  it("T-PO-7: nhận vượt số đặt cần xác nhận", async () => {
    const before = await stockOf(db, "LNS274");
    const { poId, itemId } = await orderedPo(2);

    await expect(receivePurchaseOrder(db, poId, [{ itemId, qtyReceived: 3 }])).rejects.toThrow(/vượt/);
    const mid = await stockOf(db, "LNS274");
    expect(mid.onHand).toBe(before.onHand);
    expect((await getPurchaseOrder(db, poId)).po.status).toBe("ORDERED");

    await receivePurchaseOrder(db, poId, [{ itemId, qtyReceived: 3 }], "Kho", { allowOverReceive: true });
    expect((await stockOf(db, "LNS274")).onHand).toBe(before.onHand + 30);
    expect((await getPurchaseOrder(db, poId)).po.status).toBe("RECEIVED");
  });

  it("T-PO-7b: nhận đúng hoặc thiếu không cần xác nhận", async () => {
    const { poId, itemId } = await orderedPo(2);
    await receivePurchaseOrder(db, poId, [{ itemId, qtyReceived: 2 }]);
    expect((await getPurchaseOrder(db, poId)).po.status).toBe("RECEIVED");
  });

  it("T-CAT-6: tạo / sửa khách sỉ và nhà cung cấp, dùng được ngay", async () => {
    const c = await createCustomer(db, { code: "C-900", name: "Saigon Mart", phone: "1", address: "9 Test Rd" });
    await expect(createCustomer(db, { code: "C-900", name: "Trùng" })).rejects.toThrow(DomainError);
    await expect(createCustomer(db, { code: "", name: "Thiếu mã" })).rejects.toThrow(DomainError);
    await expect(createCustomer(db, { code: "C-901", name: "  " })).rejects.toThrow(DomainError);
    await updateCustomer(db, c.id, { name: "Saigon Mart HQ", address: "10 Test Rd", isActive: true });
    expect((await listCustomers(db, "WHOLESALE")).some((x) => x.code === "C-900" && x.name === "Saigon Mart HQ")).toBe(true);

    const order = await createDraftOrder(db, { channel: "WHOLESALE", customerId: c.id, lines: [await line("LNS217", "UNIT", 1)] });
    const [o] = await db.select().from(s.salesOrders).where(eq(s.salesOrders.id, order.id));
    expect(o.shipTo).toBe("10 Test Rd");

    const sup = await createSupplier(db, { code: "S-900", name: "Nam Duong Co", contact: "a@b.example" });
    await expect(createSupplier(db, { code: "S-900", name: "Trùng" })).rejects.toThrow(DomainError);
    await updateSupplier(db, sup.id, { name: "Nam Duong Company", isActive: true });
    expect((await listSuppliers(db)).some((x) => x.code === "S-900" && x.name === "Nam Duong Company")).toBe(true);
    const po = await createPurchaseOrder(db, { supplierId: sup.id, lines: [await line("LNS246", "CARTON", 1)] });
    expect(po.poNo).toMatch(/^PO-\d{6}$/);

    await updateSupplier(db, sup.id, { name: "Nam Duong Company", isActive: false });
    expect((await listSuppliers(db)).some((x) => x.code === "S-900")).toBe(false);
  });

  it("T-EXP-1: xuất sổ kho CSV theo khoảng ngày", async () => {
    const lns246 = await productBySku(db, "LNS246");
    await adjustStock(db, { productId: lns246.id, type: "DAMAGE_OUT", qtyDelta: -2, note: 'Móp, "vỡ", nắp' });

    const all = await exportMovementsCsv(db);
    const rows = parseCsv(all);
    expect(rows[0]).toEqual(["date", "sku", "name", "type", "qty_delta", "balance_after", "ref", "note", "created_by"]);
    const body = rows.slice(1);
    expect(body.length).toBe((await db.select().from(s.stockMovements)).length);
    const stock = await db.select().from(s.stockLevels);
    const products = await db.select().from(s.products);
    for (const st of stock) {
      const sku = products.find((p) => p.id === st.productId)!.sku;
      const sum = body.filter((r) => r[1] === sku).reduce((a, r) => a + Number(r[4]), 0);
      expect(sum, sku).toBe(st.onHand);
    }
    expect(body.some((r) => r[7] === 'Móp, "vỡ", nắp')).toBe(true);

    const from = new Date(Date.UTC(2026, 11, 3));
    const to = new Date(Date.UTC(2026, 11, 5));
    const ranged = parseCsv(await exportMovementsCsv(db, { from, to })).slice(1);
    expect(ranged.length).toBeGreaterThan(0);
    expect(ranged.length).toBeLessThan(body.length);
    for (const r of ranged) {
      const d = new Date(r[0]);
      expect(d >= from && d < new Date(to.getTime() + 86_400_000)).toBe(true);
    }
  });
});

describe("nhóm C: SKU ngừng bán giữa chừng", () => {
  it("T-CAT-5: đơn CONFIRMED vẫn xuất được, đơn DRAFT không xác nhận được", async () => {
    const p = await productBySku(db, "LNS259");
    const confirmed = await createDraftOrder(db, { channel: "WHOLESALE", customerId, lines: [await line("LNS259", "UNIT", 3)] });
    await confirmOrder(db, confirmed.id);
    const draft = await createDraftOrder(db, { channel: "WHOLESALE", customerId, lines: [await line("LNS259", "UNIT", 2)] });

    await updateProduct(db, p.id, {
      name: p.name,
      nameVi: p.nameVi ?? "",
      brand: p.brand ?? "",
      specText: p.specText ?? "",
      reorderLevel: p.reorderLevel,
      reorderQty: p.reorderQty,
      prices: {},
      isActive: false,
    });

    await shipOrder(db, confirmed.id);
    const before = await inventorySnapshot(db);
    await expect(confirmOrder(db, draft.id)).rejects.toThrow(/LNS259/);
    expect(await inventorySnapshot(db)).toEqual(before);
    const [d] = await db.select().from(s.salesOrders).where(eq(s.salesOrders.id, draft.id));
    expect(d.status).toBe("DRAFT");
  });
});

describe("nhóm D: reset lặp lại", () => {
  it("T-DEMO-4: reset 2 lần cho cùng snapshot; sau reset chạy lại luồng chính được", async () => {
    const first = await dumpAll(db);
    await resetDemoData(db);
    const second = await dumpAll(db);
    expect(stripVolatile(second)).toEqual(stripVolatile(first));

    const { id, orderNo } = await createDraftOrder(db, { channel: "WHOLESALE", customerId, lines: [await line("LNS217", "CARTON", 1)] });
    expect(orderNo).toBe("SO-000008");
    await confirmOrder(db, id);
    await shipOrder(db, id);
    await completeOrder(db, id);
    await resetDemoData(db);
    expect(stripVolatile(await dumpAll(db))).toEqual(stripVolatile(first));
  });
});

/** createdAt của bảng danh mục dùng defaultNow, nên bỏ khi so sánh giữa 2 lần reset. */
function stripVolatile<T extends Record<string, unknown[]>>(snap: T) {
  const out: Record<string, unknown[]> = {};
  for (const [k, rows] of Object.entries(snap)) {
    out[k] = rows.map((r) =>
      Object.fromEntries(Object.entries(r as object).filter(([key]) => key !== "createdAt" && key !== "updatedAt")),
    );
  }
  return out;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else if (ch !== "\r") cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
