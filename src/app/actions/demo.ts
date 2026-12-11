"use server";

import { cookies } from "next/headers";
import { ROLES } from "@/lib/permissions";
import { ROLE_COOKIE } from "@/lib/role";
import { resetDemoData } from "@/server/services/demo.service";
import { runAction, type ActionState } from "./_run";

export async function resetDemoAction(): Promise<ActionState> {
  return runAction(null, async ({ db }) => {
    await resetDemoData(db);
    return "/";
  });
}

export async function setRoleAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(null, async () => {
    const role = ROLES.find((r) => r === fd.get("role")) ?? "ADMIN";
    (await cookies()).set(ROLE_COOKIE, role, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  });
}
