import { notFound } from "next/navigation";
import { DomainError } from "@/domain/errors";
import type { EditorProduct } from "@/components/lines-editor";
import type { Db } from "@/server/db/client";
import { listProducts } from "@/server/services/catalog.service";
import { listStock } from "@/server/services/inventory.service";

/** Đọc id từ URL và tải dữ liệu; id sai hoặc không tồn tại thì trả trang 404. */
export async function loadOr404<T>(rawId: string, load: (id: number) => Promise<T>): Promise<T> {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  try {
    return await load(id);
  } catch (e) {
    if (e instanceof DomainError) notFound();
    throw e;
  }
}

export async function loadEditorProducts(db: Db): Promise<EditorProduct[]> {
  const [products, stock] = await Promise.all([listProducts(db), listStock(db)]);
  return products.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    uoms: p.uoms,
    available: stock.find((s) => s.productId === p.id)?.available ?? 0,
  }));
}
