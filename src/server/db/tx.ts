import { sql } from "drizzle-orm";
import type { Db } from "./client";

/** Khoá advisory dành riêng cho reset demo. */
export const RESET_LOCK_KEY = 4_242_001;

/**
 * Transaction nghiệp vụ: giữ khoá advisory dạng chia sẻ, để Reset demo (giữ khoá độc quyền)
 * chờ các thao tác đang chạy xong rồi mới TRUNCATE, và ngược lại. Không có khoá này,
 * TRUNCATE và thao tác đơn hàng khoá bảng theo thứ tự khác nhau và có thể deadlock (T-DEMO-3).
 */
export function runTx<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock_shared(${RESET_LOCK_KEY})`);
    return fn(tx);
  });
}

/** Transaction độc quyền cho Reset demo. */
export function runExclusiveTx<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RESET_LOCK_KEY})`);
    return fn(tx);
  });
}
