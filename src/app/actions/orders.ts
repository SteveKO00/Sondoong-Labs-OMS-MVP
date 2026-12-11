"use server";

import { DomainError } from "@/domain/errors";
import {
  cancelOrder,
  completeOrder,
  confirmOrder,
  createDraftOrder,
  importEcommerceOrder,
  shipOrder,
  updateDraftOrder,
} from "@/server/services/order.service";
import { runAction, type ActionState } from "./_run";
import { idSchema, optionalText, orderLinesSchema, parseJsonField, text } from "./schemas";

export async function saveOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("order.write", async ({ db }) => {
    const lines = orderLinesSchema.parse(parseJsonField(fd, "lines"));
    const note = optionalText(fd, "note");
    const orderId = text(fd, "orderId");
    if (orderId) {
      const id = idSchema.parse(orderId);
      await updateDraftOrder(db, id, { lines, note });
      return `/orders/${id}`;
    }
    if (text(fd, "channel") === "ECOMMERCE") {
      const res = await importEcommerceOrder(db, {
        platform: text(fd, "platform"),
        externalOrderId: text(fd, "externalOrderId"),
        buyerName: text(fd, "buyerName"),
        shipTo: text(fd, "shipTo"),
        billTo: optionalText(fd, "billTo"),
        note,
        lines,
      });
      return `/orders/${res.orderId}`;
    }
    const customerId = text(fd, "customerId");
    if (!customerId) throw new DomainError("Phải chọn khách hàng.");
    const created = await createDraftOrder(db, {
      channel: "WHOLESALE",
      customerId: idSchema.parse(customerId),
      shipTo: optionalText(fd, "shipTo"),
      billTo: optionalText(fd, "billTo"),
      note,
      lines,
    });
    return `/orders/${created.id}`;
  });
}

export async function confirmOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("order.write", ({ db }) => confirmOrder(db, idSchema.parse(fd.get("id"))));
}

export async function shipOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("order.ship", ({ db, actor }) => shipOrder(db, idSchema.parse(fd.get("id")), actor));
}

export async function completeOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("order.write", ({ db }) => completeOrder(db, idSchema.parse(fd.get("id"))));
}

export async function cancelOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("order.write", ({ db }) => cancelOrder(db, idSchema.parse(fd.get("id"))));
}
