import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { DomainError } from "@/domain/errors";
import { can, ROLE_LABEL, type Permission, type Role } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb, type Db } from "@/server/db/client";

export type ActionState = { error: string } | null;

/**
 * Khung chung cho server action: kiểm tra quyền, gọi service, đổi lỗi nghiệp vụ thành thông báo,
 * làm mới dữ liệu và chuyển trang nếu hàm trả về đường dẫn.
 */
export async function runAction(
  permission: Permission | null,
  fn: (ctx: { db: Db; role: Role; actor: string }) => Promise<string | void>,
): Promise<ActionState> {
  let to: string | void;
  try {
    const role = await getRole();
    if (permission && !can(role, permission)) {
      throw new DomainError(`Vai trò ${ROLE_LABEL[role]} không có quyền thực hiện thao tác này.`);
    }
    to = await fn({ db: getDb(), role, actor: ROLE_LABEL[role] });
  } catch (e) {
    if (e instanceof DomainError) return { error: e.message };
    if (e instanceof ZodError) return { error: "Dữ liệu nhập không hợp lệ: " + e.issues.map((i) => i.message).join("; ") };
    throw e;
  }
  revalidatePath("/", "layout");
  if (to) redirect(to);
  return null;
}
