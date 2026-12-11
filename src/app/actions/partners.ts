"use server";

import { createCustomer, createSupplier, updateCustomer, updateSupplier } from "@/server/services/catalog.service";
import { runAction, type ActionState } from "./_run";
import { idSchema, optionalText, text } from "./schemas";

export async function saveCustomerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("order.write", async ({ db }) => {
    const id = text(fd, "id");
    const common = { name: text(fd, "name"), phone: optionalText(fd, "phone"), address: optionalText(fd, "address") };
    if (id) {
      await updateCustomer(db, idSchema.parse(id), { ...common, isActive: fd.get("isActive") === "on" });
    } else {
      await createCustomer(db, { ...common, code: text(fd, "code") });
    }
    return "/customers";
  });
}

export async function saveSupplierAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction("po.write", async ({ db }) => {
    const id = text(fd, "id");
    const common = { name: text(fd, "name"), contact: optionalText(fd, "contact") };
    if (id) {
      await updateSupplier(db, idSchema.parse(id), { ...common, isActive: fd.get("isActive") === "on" });
    } else {
      await createSupplier(db, { ...common, code: text(fd, "code") });
    }
    return "/suppliers";
  });
}
