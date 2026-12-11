"use server";

import { z } from "zod";
import { DomainError } from "@/domain/errors";
import { UOMS } from "@/domain/uom";
import { getProduct } from "@/server/services/catalog.service";
import { adjustStock } from "@/server/services/inventory.service";
import { runAction, type ActionState } from "./_run";
import { idSchema, text } from "./schemas";

const KINDS = ["INCREASE", "DECREASE", "DAMAGE"] as const;

export async function adjustStockAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("stock.adjust", async ({ db, actor }) => {
    const productId = idSchema.parse(fd.get("productId"));
    const kind = z.enum(KINDS).parse(fd.get("kind"));
    const uom = z.enum(UOMS).parse(fd.get("uom"));
    const rawQty = text(fd, "qty");
    if (!/^\d+$/.test(rawQty) || Number(rawQty) === 0) throw new DomainError("Số lượng phải là số nguyên dương.");
    const product = await getProduct(db, productId);
    const factor = product.uoms.find((u) => u.uom === uom)?.factorToBase;
    if (!factor) throw new DomainError(`Sản phẩm ${product.sku} không có đơn vị ${uom}.`);
    const qtyBase = Number(rawQty) * factor;
    await adjustStock(db, {
      productId,
      type: kind === "DAMAGE" ? "DAMAGE_OUT" : "ADJUSTMENT",
      qtyDelta: kind === "INCREASE" ? qtyBase : -qtyBase,
      note: text(fd, "note"),
      createdBy: actor,
    });
  });
}
