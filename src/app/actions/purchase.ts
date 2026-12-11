"use server";

import { z } from "zod";
import { DomainError } from "@/domain/errors";
import {
  cancelPurchaseOrder,
  createPurchaseOrder,
  createSuggestedPurchaseOrder,
  getPurchaseOrder,
  placePurchaseOrder,
  receivePurchaseOrder,
} from "@/server/services/purchase.service";
import { runAction, type ActionState } from "./_run";
import { idSchema, optionalText, parseJsonField, poLinesSchema, text } from "./schemas";

function supplierIdOf(fd: FormData): number {
  if (!text(fd, "supplierId")) throw new DomainError("Phải chọn nhà cung cấp.");
  return idSchema.parse(fd.get("supplierId"));
}

export async function savePoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("po.write", async ({ db }) => {
    const lines = poLinesSchema.parse(parseJsonField(fd, "lines"));
    const expected = text(fd, "expectedDate");
    const created = await createPurchaseOrder(db, {
      supplierId: supplierIdOf(fd),
      expectedDate: expected ? new Date(`${expected}T00:00:00Z`) : undefined,
      note: optionalText(fd, "note"),
      lines,
    });
    return `/purchase-orders/${created.id}`;
  });
}

export async function suggestPoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("po.write", async ({ db }) => {
    const productIds = z.array(idSchema).parse(fd.getAll("productId"));
    if (productIds.length === 0) throw new DomainError("Hãy chọn ít nhất 1 sản phẩm để đề xuất nhập.");
    const created = await createSuggestedPurchaseOrder(db, { supplierId: supplierIdOf(fd), productIds });
    return `/purchase-orders/${created.id}`;
  });
}

export async function placePoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("po.write", ({ db }) => placePurchaseOrder(db, idSchema.parse(fd.get("id"))));
}

export async function cancelPoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("po.write", ({ db }) => cancelPurchaseOrder(db, idSchema.parse(fd.get("id"))));
}

export async function receivePoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("po.write", async ({ db, actor }) => {
    const id = idSchema.parse(fd.get("id"));
    const { items } = await getPurchaseOrder(db, id);
    const received = items.map((item) => {
      const raw = text(fd, `recv_${item.id}`);
      if (raw === "" || !/^\d+$/.test(raw)) {
        throw new DomainError(`Số lượng nhận của ${item.sku} phải là số nguyên không âm.`);
      }
      return { itemId: item.id, qtyReceived: Number(raw) };
    });
    await receivePurchaseOrder(db, id, received, actor, { allowOverReceive: fd.get("allowOverReceive") === "on" });
  });
}
