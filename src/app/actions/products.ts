"use server";

import { DomainError } from "@/domain/errors";
import { parseUsdToCents } from "@/domain/money";
import type { Uom } from "@/domain/uom";
import { createProduct, getProduct, updateProduct } from "@/server/services/catalog.service";
import { runAction, type ActionState } from "./_run";
import { idSchema, optionalText, text } from "./schemas";

function intField(fd: FormData, name: string, label: string): number {
  const raw = text(fd, name);
  if (!/^\d+$/.test(raw)) throw new DomainError(`${label} phải là số nguyên không âm.`);
  return Number(raw);
}

export async function saveProductAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("catalog.write", async ({ db }) => {
    const common = {
      name: text(fd, "name"),
      nameVi: text(fd, "nameVi"),
      brand: text(fd, "brand"),
      specText: text(fd, "specText"),
      reorderLevel: intField(fd, "reorderLevel", "Ngưỡng cảnh báo"),
      reorderQty: intField(fd, "reorderQty", "Số lượng nhập gợi ý"),
    };
    const productId = text(fd, "productId");
    if (productId) {
      const id = idSchema.parse(productId);
      const product = await getProduct(db, id);
      const prices: Partial<Record<Uom, number>> = {};
      for (const u of product.uoms) prices[u.uom] = parseUsdToCents(text(fd, `price_${u.uom}`));
      await updateProduct(db, id, { ...common, prices, isActive: fd.get("isActive") === "on" });
      return "/products";
    }
    const unitsPerPack = optionalText(fd, "unitsPerPack");
    await createProduct(db, {
      ...common,
      sku: text(fd, "sku"),
      unitsPerCarton: intField(fd, "unitsPerCarton", "Số lẻ mỗi thùng"),
      unitsPerPack: unitsPerPack ? intField(fd, "unitsPerPack", "Số lẻ mỗi lốc") : undefined,
      unitPriceCents: parseUsdToCents(text(fd, "price_UNIT")),
      packPriceCents: unitsPerPack ? parseUsdToCents(text(fd, "price_PACK")) : undefined,
      cartonPriceCents: parseUsdToCents(text(fd, "price_CARTON")),
    });
    return "/products";
  });
}
