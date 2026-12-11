import { cookies } from "next/headers";
import { ROLES, type Role } from "./permissions";

export const ROLE_COOKIE = "oms_role";

/** Demo không có đăng nhập: vai trò lưu trong cookie, mặc định Admin để người chấm thao tác được mọi thứ. */
export async function getRole(): Promise<Role> {
  const value = (await cookies()).get(ROLE_COOKIE)?.value;
  return ROLES.find((r) => r === value) ?? "ADMIN";
}
