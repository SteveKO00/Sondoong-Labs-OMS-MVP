"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { setRoleAction } from "@/app/actions/demo";
import { ROLE_LABEL, ROLES, type Role } from "@/lib/permissions";
import { ActionForm } from "./action-form";

const ITEMS = [
  { href: "/", label: "Tổng quan" },
  { href: "/orders", label: "Đơn bán" },
  { href: "/invoices", label: "Hoá đơn" },
  { href: "/inventory", label: "Tồn kho" },
  { href: "/purchase-orders", label: "Đơn nhập" },
  { href: "/products", label: "Sản phẩm" },
  { href: "/customers", label: "Khách sỉ" },
  { href: "/suppliers", label: "Nhà cung cấp" },
  { href: "/uat", label: "Kịch bản UAT" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`whitespace-nowrap rounded-md px-3 py-2 text-sm ${
              active ? "bg-slate-900 font-medium text-white" : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function RoleSwitcher({ role }: { role: Role }) {
  const ref = useRef<HTMLSelectElement>(null);
  return (
    <ActionForm action={setRoleAction} className="flex items-center gap-2 text-sm">
      <label htmlFor="role" className="text-slate-600">
        Vai trò
      </label>
      <select
        id="role"
        name="role"
        ref={ref}
        defaultValue={role}
        key={role}
        onChange={() => ref.current?.form?.requestSubmit()}
        className="rounded-md border border-slate-300 bg-white px-2 py-1"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
    </ActionForm>
  );
}
