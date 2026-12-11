import { getDb } from "@/server/db/client";
import { exportMovementsCsv } from "@/server/services/inventory.service";

export const dynamic = "force-dynamic";

function parseDay(v: string | null): Date | undefined {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Tải sổ kho CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). ?from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const from = parseDay(url.searchParams.get("from"));
  const to = parseDay(url.searchParams.get("to"));
  const csv = await exportMovementsCsv(getDb(), { from, to });
  const name = `so-kho${from ? `_${url.searchParams.get("from")}` : ""}${to ? `_${url.searchParams.get("to")}` : ""}.csv`;
  return new Response("﻿" + csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
