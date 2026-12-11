import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

/** Kiểu DB chung cho service: chạy được trên cả node-postgres (prod) và PGlite (test). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { omsPool?: Pool };

export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu biến môi trường DATABASE_URL (xem .env.example).");
  globalForDb.omsPool ??= new Pool({ connectionString: url, max: 5 });
  return drizzle(globalForDb.omsPool, { schema, casing: "snake_case" });
}

export async function closeDb(): Promise<void> {
  await globalForDb.omsPool?.end();
  globalForDb.omsPool = undefined;
}
