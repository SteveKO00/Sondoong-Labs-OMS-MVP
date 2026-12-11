/**
 * T-PERM-1, T-VAL-1: gọi server action trực tiếp (không qua UI).
 * T-ARCH-1: quét mã nguồn giữ bất biến kiến trúc.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { assertInventoryInvariants, inventorySnapshot, orderByNo, productBySku } from "./helpers";
import { createTestDb } from "./test-db";

const state: { db?: Db; role?: string } = {};

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "oms_role" && state.role ? { value: state.role } : undefined),
    set: () => {},
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT", to });
  },
}));
vi.mock("@/server/db/client", () => ({ getDb: () => state.db }));

const { resetDemoData } = await import("@/server/services/demo.service");
const orders = await import("@/app/actions/orders");
const inventory = await import("@/app/actions/inventory");
const products = await import("@/app/actions/products");
const purchase = await import("@/app/actions/purchase");

let db: Db;

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

/** Gọi action; redirect của Next coi là thành công. */
async function call(fn: (prev: null, f: FormData) => Promise<unknown>, fields: Record<string, string>) {
  try {
    return await fn(null, fd(fields));
  } catch (e) {
    if ((e as { digest?: string }).digest === "NEXT_REDIRECT") return null;
    throw e;
  }
}

async function dataSnapshot() {
  return {
    inv: await inventorySnapshot(db),
    orders: await db.select().from(s.salesOrders).orderBy(s.salesOrders.id),
    products: await db.select().from(s.products).orderBy(s.products.id),
    uoms: await db.select().from(s.productUoms).orderBy(s.productUoms.id),
    pos: await db.select().from(s.purchaseOrders).orderBy(s.purchaseOrders.id),
  };
}

beforeAll(async () => {
  process.env.DEMO_MODE = "true";
  db = await createTestDb();
  state.db = db;
});

beforeEach(async () => {
  state.role = undefined;
  await resetDemoData(db);
});

afterEach(async () => {
  await assertInventoryInvariants(db);
});

describe("T-PERM-1: server action kiểm quyền phía server", () => {
  it("Sales không xuất kho, điều chỉnh, sửa danh mục, nhận hàng được", async () => {
    state.role = "SALES";
    const before = await dataSnapshot();
    const confirmed = (await db.select().from(s.salesOrders).where(eq(s.salesOrders.status, "CONFIRMED")))[0];
    const lns217 = await productBySku(db, "LNS217");
    const [ordered] = await db.select().from(s.purchaseOrders).where(eq(s.purchaseOrders.status, "ORDERED"));

    const results = [
      await call(orders.shipOrderAction, { id: String(confirmed.id) }),
      await call(inventory.adjustStockAction, { productId: String(lns217.id), kind: "INCREASE", uom: "UNIT", qty: "5", note: "x" }),
      await call(products.saveProductAction, {
        productId: String(lns217.id), name: "Hack", nameVi: "", brand: "", specText: "", reorderLevel: "0", reorderQty: "0",
        price_UNIT: "0.01", price_PACK: "0.01", price_CARTON: "0.01", isActive: "on",
      }),
      await call(purchase.receivePoAction, { id: String(ordered.id) }),
    ];
    for (const r of results) expect(r).toEqual({ error: expect.stringMatching(/không có quyền/) });
    expect(await dataSnapshot()).toEqual(before);
  });

  it("Kho không tạo, xác nhận, huỷ đơn bán được", async () => {
    state.role = "WAREHOUSE";
    const before = await dataSnapshot();
    const draft = await orderByNo(db, "SO-000006");
    const c = (await db.select().from(s.customers).where(eq(s.customers.code, "C-001")))[0];
    const lns217 = await productBySku(db, "LNS217");
    const results = [
      await call(orders.saveOrderAction, {
        channel: "WHOLESALE", customerId: String(c.id), lines: JSON.stringify([{ productId: lns217.id, uom: "UNIT", qty: 1 }]),
      }),
      await call(orders.confirmOrderAction, { id: String(draft.id) }),
      await call(orders.cancelOrderAction, { id: String(draft.id) }),
    ];
    for (const r of results) expect(r).toEqual({ error: expect.stringMatching(/không có quyền/) });
    expect(await dataSnapshot()).toEqual(before);
  });
});

describe("T-VAL-1: dữ liệu bậy trả lỗi tiếng Việt, không ném lỗi 500", () => {
  it("các form nhập bậy đều trả { error } và không đổi dữ liệu", async () => {
    state.role = "ADMIN";
    const before = await dataSnapshot();
    const lns217 = await productBySku(db, "LNS217");
    const c = (await db.select().from(s.customers).where(eq(s.customers.code, "C-001")))[0];
    const cases: [string, (p: null, f: FormData) => Promise<unknown>, Record<string, string>][] = [
      ["id chữ", orders.confirmOrderAction, { id: "abc" }],
      ["id không tồn tại", orders.confirmOrderAction, { id: "999999" }],
      ["xuất đơn không tồn tại", orders.shipOrderAction, { id: "999999" }],
      ["dòng hàng không phải JSON", orders.saveOrderAction, { channel: "WHOLESALE", customerId: String(c.id), lines: "{oops" }],
      ["sản phẩm không tồn tại", orders.saveOrderAction, { channel: "WHOLESALE", customerId: String(c.id), lines: JSON.stringify([{ productId: 999999, uom: "UNIT", qty: 1 }]) }],
      ["số lượng chữ", orders.saveOrderAction, { channel: "WHOLESALE", customerId: String(c.id), lines: JSON.stringify([{ productId: lns217.id, uom: "UNIT", qty: "ba" }]) }],
      ["khách không tồn tại", orders.saveOrderAction, { channel: "WHOLESALE", customerId: "999999", lines: JSON.stringify([{ productId: lns217.id, uom: "UNIT", qty: 1 }]) }],
      ["đơn sàn thiếu mã", orders.saveOrderAction, { channel: "ECOMMERCE", platform: "Walmart", externalOrderId: "", buyerName: "A", shipTo: "B", lines: JSON.stringify([{ productId: lns217.id, uom: "UNIT", qty: 1 }]) }],
      ["điều chỉnh SKU không tồn tại", inventory.adjustStockAction, { productId: "999999", kind: "INCREASE", uom: "UNIT", qty: "1", note: "x" }],
      ["điều chỉnh số thập phân", inventory.adjustStockAction, { productId: String(lns217.id), kind: "INCREASE", uom: "UNIT", qty: "1.5", note: "x" }],
      ["điều chỉnh loại lạ", inventory.adjustStockAction, { productId: String(lns217.id), kind: "STEAL", uom: "UNIT", qty: "1", note: "x" }],
      ["nhận PO không tồn tại", purchase.receivePoAction, { id: "999999" }],
      ["giá sản phẩm sai", products.saveProductAction, {
        sku: "NEW-1", name: "X", nameVi: "", brand: "", specText: "", reorderLevel: "0", reorderQty: "0",
        unitsPerCarton: "12", unitsPerPack: "", price_UNIT: "abc", price_CARTON: "10",
      }],
    ];
    for (const [label, fn, fields] of cases) {
      let result: unknown;
      try {
        result = await call(fn, fields);
      } catch (e) {
        throw new Error(`${label}: ném lỗi thay vì trả { error }: ${(e as Error).message}`);
      }
      expect(result, label).toEqual({ error: expect.any(String) });
      expect((result as { error: string }).error, label).not.toMatch(/violates|constraint|syntax|undefined|TypeError/i);
    }
    expect(await dataSnapshot()).toEqual(before);
  });

  it("ghi chú chứa HTML được lưu nguyên văn và giao diện không dùng dangerouslySetInnerHTML", async () => {
    state.role = "ADMIN";
    const lns217 = await productBySku(db, "LNS217");
    const xss = '<img src=x onerror="alert(1)">';
    const r = await call(inventory.adjustStockAction, { productId: String(lns217.id), kind: "INCREASE", uom: "UNIT", qty: "1", note: xss });
    expect(r).toBeNull();
    const notes = (await db.select().from(s.stockMovements)).map((m) => m.note);
    expect(notes).toContain(xss);
    const offenders = sourceFiles("src").filter((f) => readFileSync(f, "utf8").includes("dangerouslySetInnerHTML"));
    expect(offenders).toEqual([]);
  });
});

describe("T-ARCH-1: bất biến kiến trúc", () => {
  it("chỉ inventory.service và seed ghi tồn kho / sổ kho; domain không import DB hay Next", () => {
    const writers = /\b(insert|update|delete)\(\s*(stockLevels|stockMovements|s\.stockLevels|s\.stockMovements)\b|\b(INSERT INTO|UPDATE|DELETE FROM)\s+stock_(levels|movements)\b/;
    const allowed = new Set(["src/server/services/inventory.service.ts", "src/server/db/seed.ts"]);
    const bad = sourceFiles("src").filter((f) => !allowed.has(f) && writers.test(readFileSync(f, "utf8")));
    expect(bad, "file ghi tồn kho ngoài inventory.service").toEqual([]);

    const domainImports = sourceFiles("src/domain").filter((f) =>
      /from\s+["'](drizzle-orm|pg|next\/|react|@\/server|@\/app|@\/lib)/.test(readFileSync(f, "utf8")),
    );
    expect(domainImports, "domain import hạ tầng").toEqual([]);

    const appWritesDb = sourceFiles("src/app").filter((f) => /from\s+["']@\/server\/db\/schema["']/.test(readFileSync(f, "utf8")));
    expect(appWritesDb, "app import schema trực tiếp").toEqual([]);
  });
});

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sourceFiles(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(p);
  }
  return out;
}
