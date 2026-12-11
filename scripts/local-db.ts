/**
 * Chạy PostgreSQL cục bộ (không cần Neon, không cần cài Postgres) cho dev và chạy thử.
 * Dữ liệu nằm trong .local-pg/. Dừng bằng Ctrl+C.
 *   DATABASE_URL=postgresql://postgres:postgres@localhost:5433/oms
 */
import EmbeddedPostgres from "embedded-postgres";

const port = Number(process.env.LOCAL_PG_PORT ?? 5433);
const pg = new EmbeddedPostgres({
  databaseDir: process.env.LOCAL_PG_DIR ?? "./.local-pg",
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  onLog: () => {},
});

async function main() {
  await pg.initialise().catch((e: unknown) => {
    // Thư mục dữ liệu đã có từ lần chạy trước
    if (!String(e).includes("exists")) throw e;
  });
  await pg.start();
  for (const name of ["oms", "oms_test"]) {
    await pg.createDatabase(name).catch(() => {});
  }
  console.log(`Postgres cục bộ đang chạy: postgresql://postgres:postgres@localhost:${port}/oms`);
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
