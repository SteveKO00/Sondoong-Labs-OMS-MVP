import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import type { Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";

/**
 * Mặc định: Postgres in-memory (PGlite), đã chạy migration thật trong ./drizzle.
 * Nếu có TEST_DATABASE_URL (Postgres thật, ví dụ `npm run db:local`): mỗi file test
 * dùng 1 database riêng tạo mới, để chạy song song và kiểm được nhiều kết nối đồng thời.
 */
export async function createTestDb(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
    await migrate(db, { migrationsFolder: "./drizzle" });
    return db;
  }
  const name = `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const target = new URL(url);
  target.pathname = `/${name}`;
  const db = drizzlePg(new Pool({ connectionString: target.toString(), max: 10 }), { schema, casing: "snake_case" });
  await migratePg(db, { migrationsFolder: "./drizzle" });
  return db;
}

export const hasRealPostgres = Boolean(process.env.TEST_DATABASE_URL);
