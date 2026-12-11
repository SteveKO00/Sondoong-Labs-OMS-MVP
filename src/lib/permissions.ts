export const ROLES = ["SALES", "WAREHOUSE", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  SALES: "Sales",
  WAREHOUSE: "Kho",
  ADMIN: "Admin",
};

export type Permission = "order.write" | "order.ship" | "po.write" | "stock.adjust" | "catalog.write";

const GRANTS: Record<Role, readonly Permission[]> = {
  SALES: ["order.write"],
  WAREHOUSE: ["order.ship", "po.write", "stock.adjust"],
  ADMIN: ["order.write", "order.ship", "po.write", "stock.adjust", "catalog.write"],
};

export function can(role: Role, permission: Permission): boolean {
  return GRANTS[role].includes(permission);
}
