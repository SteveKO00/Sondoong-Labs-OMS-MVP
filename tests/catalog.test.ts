import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DomainError } from "@/domain/errors";
import { parseUsdToCents } from "@/domain/money";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { createProduct, listProducts, updateProduct } from "@/server/services/catalog.service";
import { resetDemoData } from "@/server/services/demo.service";
import { adjustStock, listMovements, listStock } from "@/server/services/inventory.service";
import { listInvoices } from "@/server/services/invoice.service";
import { createDraftOrder, listOrders } from "@/server/services/order.service";
import { listPurchaseOrders } from "@/server/services/purchase.service";
import { assertInventoryInvariants, productBySku } from "./helpers";
import { createTestDb } from "./test-db";

let db: Db;

beforeAll(async () => {
  process.env.DEMO_MODE = "true";
  db = await createTestDb();
});
beforeEach(async () => {
  await resetDemoData(db);
});
afterEach(async () => {
  await assertInventoryInvariants(db);
});

const newProduct = {
  sku: "LNS999",
  name: "Test Rice Cracker 100G",
  nameVi: "Bánh gạo thử",
  brand: "Richy",
  specText: "100GR x 20",
  unitsPerCarton: 20,
  unitsPerPack: 5,
  unitPriceCents: 150,
  packPriceCents: 700,
  cartonPriceCents: 2500,
  reorderLevel: 40,
  reorderQty: 200,
};

describe("danh mục sản phẩm", () => {
  it("T-CAT-1: tạo sản phẩm mới với 3 đơn vị, tồn 0", async () => {
    const { id } = await createProduct(db, newProduct);
    const row = (await listProducts(db)).find((p) => p.id === id)!;
    expect(row.uoms.map((u) => [u.uom, u.factorToBase, u.priceCents])).toEqual([
      ["UNIT", 1, 150],
      ["PACK", 5, 700],
      ["CARTON", 20, 2500],
    ]);
    const st = (await listStock(db)).find((r) => r.sku === "LNS999")!;
    expect(st).toMatchObject({ onHand: 0, reserved: 0, isLow: true });
    // Nhập tồn đầu bằng điều chỉnh, rồi lên đơn được
    await adjustStock(db, { productId: id, type: "ADJUSTMENT", qtyDelta: 100, note: "Tồn đầu" });
    const [c] = await db.select().from(s.customers).limit(1);
    await createDraftOrder(db, { channel: "WHOLESALE", customerId: c.id, lines: [{ productId: id, uom: "PACK", qty: 2 }] });
  });

  it("T-CAT-2: từ chối SKU trùng và quy cách không hợp lệ", async () => {
    const n = (await listProducts(db, { includeInactive: true })).length;
    await expect(createProduct(db, { ...newProduct, sku: "LNS217" })).rejects.toThrow(/đã tồn tại/);
    await expect(createProduct(db, { ...newProduct, sku: "  " })).rejects.toThrow(DomainError);
    await expect(createProduct(db, { ...newProduct, unitsPerCarton: 0 })).rejects.toThrow(DomainError);
    // Thùng phải chia hết cho lốc
    await expect(createProduct(db, { ...newProduct, unitsPerPack: 6 })).rejects.toThrow(DomainError);
    await expect(createProduct(db, { ...newProduct, cartonPriceCents: -1 })).rejects.toThrow(DomainError);
    await expect(createProduct(db, { ...newProduct, unitsPerPack: 5, packPriceCents: undefined })).rejects.toThrow(DomainError);
    expect((await listProducts(db, { includeInactive: true })).length).toBe(n);
  });

  it("T-CAT-3: sửa giá, ngưỡng, ngừng kinh doanh", async () => {
    const p = await productBySku(db, "LNS246"); // khả dụng 170, ngưỡng 96
    await updateProduct(db, p.id, {
      name: "Sriracha 830G (new)",
      reorderLevel: 200,
      reorderQty: 300,
      prices: { UNIT: 600, CARTON: 5000 },
    });
    const row = (await listProducts(db)).find((x) => x.id === p.id)!;
    expect(row.name).toBe("Sriracha 830G (new)");
    expect(row.uoms.map((u) => [u.uom, u.factorToBase, u.priceCents])).toEqual([
      ["UNIT", 1, 600],
      ["CARTON", 12, 5000],
    ]);
    expect((await listStock(db)).find((r) => r.sku === "LNS246")!.isLow).toBe(true);
    await expect(updateProduct(db, p.id, { prices: { CARTON: -5 } })).rejects.toThrow(DomainError);
    await expect(updateProduct(db, p.id, { reorderLevel: -1 })).rejects.toThrow(DomainError);
    await expect(updateProduct(db, 99999, { name: "x" })).rejects.toThrow(DomainError);

    await updateProduct(db, p.id, { isActive: false });
    expect((await listProducts(db)).some((x) => x.id === p.id)).toBe(false);
    expect((await listProducts(db, { includeInactive: true })).some((x) => x.id === p.id)).toBe(true);
    expect((await listStock(db)).some((r) => r.sku === "LNS246")).toBe(false);
  });

  it("T-CAT-4: đổi chuỗi tiền USD sang cents không dùng số thực", () => {
    expect(parseUsdToCents("24")).toBe(2400);
    expect(parseUsdToCents("24.5")).toBe(2450);
    expect(parseUsdToCents(" $1,284.70 ")).toBe(128470);
    expect(parseUsdToCents("0.07")).toBe(7);
    expect(parseUsdToCents("19.99")).toBe(1999);
    for (const bad of ["", "abc", "-1", "1.234", "1.2.3"]) {
      expect(() => parseUsdToCents(bad), bad).toThrow(DomainError);
    }
  });
});

describe("các danh sách cho giao diện", () => {
  it("T-LIST-1: danh sách đơn bán, lọc theo trạng thái và kênh", async () => {
    const all = await listOrders(db);
    expect(all.length).toBe(7);
    expect(all[0].orderNo).toBe("SO-000007"); // mới nhất trước
    expect(all[0].customerName).toBe("Pho Bay Restaurant Group");
    expect((await listOrders(db, { status: "CONFIRMED" })).map((o) => o.orderNo).sort()).toEqual(["SO-000004", "SO-000005"]);
    expect((await listOrders(db, { channel: "ECOMMERCE" })).length).toBe(2);
  });

  it("T-LIST-2: invoice, đơn nhập, ledger", async () => {
    const invoices = await listInvoices(db);
    expect(invoices.length).toBe(6);
    expect(invoices[0]).toMatchObject({ invoiceNo: "INV-000006", orderNo: "SO-000007", status: "VOID" });
    const pos = await listPurchaseOrders(db);
    expect(pos.map((p) => [p.poNo, p.status, p.supplierName, p.lineCount])).toEqual([
      ["PO-000003", "DRAFT", "Meizan Foods Export", 1],
      ["PO-000002", "ORDERED", "Jayon Tree Korea", 1],
      ["PO-000001", "RECEIVED", "Meizan Foods Export", 2],
    ]);
    const p = await productBySku(db, "LNS259");
    const moves = await listMovements(db, { productId: p.id });
    expect(moves.map((m) => [m.type, m.qtyDelta, m.balanceAfter])).toEqual([
      ["SALE_OUT", -60, 420],
      ["RECEIPT_IN", 120, 480],
      ["OPENING", 360, 360],
    ]);
    expect(moves[0].sku).toBe("LNS259");
    expect((await listMovements(db, { limit: 5 })).length).toBe(5);
  });
});
