import { sql } from "drizzle-orm";
import { DomainError } from "@/domain/errors";
import type { Db } from "../db/client";
import { seedDatabase } from "../db/seed";

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

/** Xoá toàn bộ dữ liệu và seed lại trạng thái ban đầu, trong 1 transaction. */
export async function resetDemoData(db: Db): Promise<void> {
  if (!isDemoMode()) {
    throw new DomainError("Reset dữ liệu chỉ dùng được khi DEMO_MODE=true.");
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      TRUNCATE TABLE
        stock_movements, stock_levels, invoices, sales_order_items, sales_orders,
        purchase_order_items, purchase_orders, product_uoms, products, customers, suppliers
      RESTART IDENTITY CASCADE
    `);
    await seedDatabase(tx);
  });
}
