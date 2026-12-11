/**
 * T-DEMO-3 (chỉ chạy trên Postgres thật): reset đồng thời trên link live dùng chung DB.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { DomainError } from "@/domain/errors";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { resetDemoData } from "@/server/services/demo.service";
import { cancelOrder } from "@/server/services/order.service";
import { assertInventoryInvariants, orderByNo } from "./helpers";
import { createTestDb, hasRealPostgres } from "./test-db";

let db: Db;

async function dump(d: Db) {
  const strip = (rows: Record<string, unknown>[]) =>
    rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "createdAt" && k !== "updatedAt")));
  return {
    stock: strip(await d.select().from(s.stockLevels).orderBy(s.stockLevels.productId)),
    movements: strip(await d.select().from(s.stockMovements).orderBy(s.stockMovements.id)),
    orders: strip(await d.select().from(s.salesOrders).orderBy(s.salesOrders.id)),
    invoices: strip(await d.select().from(s.invoices).orderBy(s.invoices.id)),
    pos: strip(await d.select().from(s.purchaseOrders).orderBy(s.purchaseOrders.id)),
    products: strip(await d.select().from(s.products).orderBy(s.products.id)),
  };
}

describe.skipIf(!hasRealPostgres)("T-DEMO-3: reset đồng thời", () => {
  beforeAll(async () => {
    process.env.DEMO_MODE = "true";
    db = await createTestDb();
    await resetDemoData(db);
  });

  afterEach(async () => {
    await assertInventoryInvariants(db);
  });

  it("2 reset cùng lúc: không lỗi, không deadlock, kết quả = snapshot seed", async () => {
    const seed = await dump(db);
    for (let round = 0; round < 3; round++) {
      await Promise.all([resetDemoData(db), resetDemoData(db), resetDemoData(db)]);
      expect(await dump(db)).toEqual(seed);
    }
  });

  it("reset chen với thao tác đơn: chỉ được thành công hoặc lỗi nghiệp vụ, dữ liệu vẫn nhất quán", async () => {
    for (let round = 0; round < 5; round++) {
      await resetDemoData(db);
      const so = await orderByNo(db, "SO-000004");
      const results = await Promise.allSettled([cancelOrder(db, so.id), resetDemoData(db), resetDemoData(db)]);
      for (const [i, r] of results.entries()) {
        if (r.status === "rejected") {
          expect(r.reason, `thao tác ${i} ném lỗi không phải nghiệp vụ: ${String((r.reason as { cause?: unknown }).cause ?? r.reason)}`).toBeInstanceOf(DomainError);
        }
      }
      await assertInventoryInvariants(db);
    }
  });
});
