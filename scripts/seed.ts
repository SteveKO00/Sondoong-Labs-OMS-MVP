import "dotenv/config";
import { closeDb, getDb } from "@/server/db/client";
import { resetDemoData } from "@/server/services/demo.service";

async function main() {
  process.env.DEMO_MODE = "true";
  await resetDemoData(getDb());
  console.log("Đã reset và seed dữ liệu demo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(closeDb);
