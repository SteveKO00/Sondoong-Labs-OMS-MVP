import Link from "next/link";
import type { ReactNode } from "react";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/order-status";
import { PO_STATUS_LABEL, type PoStatus } from "@/domain/po-status";
import { INVOICE_STATUS_LABEL } from "@/lib/format";

const BTN_BASE =
  "inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-50";
export const BTN = {
  primary: `${BTN_BASE} bg-slate-900 text-white hover:bg-slate-700`,
  secondary: `${BTN_BASE} border border-slate-300 bg-white text-slate-800 hover:bg-slate-100`,
  danger: `${BTN_BASE} border border-red-300 bg-white text-red-700 hover:bg-red-50`,
};

export const INPUT =
  "w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-slate-500";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {subtitle && <div className="mt-0.5 text-sm text-slate-600">{subtitle}</div>}
      </div>
      {children && <div className="flex flex-wrap items-start gap-2 print:hidden">{children}</div>}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white ${className}`}>
      {title && <h2 className="border-b border-slate-200 px-4 py-2.5 text-sm font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:whitespace-nowrap [&_thead]:bg-slate-50 [&_thead]:text-slate-600 [&_tbody_tr]:border-t [&_tbody_tr]:border-slate-100">
        {children}
      </table>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-slate-500">{children}</p>;
}

const TONE = {
  gray: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-800",
  amber: "bg-amber-100 text-amber-800",
  green: "bg-emerald-100 text-emerald-800",
  red: "bg-red-100 text-red-700",
};

export function Badge({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>;
}

const ORDER_TONE: Record<OrderStatus, keyof typeof TONE> = {
  DRAFT: "gray",
  CONFIRMED: "blue",
  SHIPPED: "amber",
  COMPLETED: "green",
  CANCELLED: "red",
};
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_TONE[status]}>{ORDER_STATUS_LABEL[status]}</Badge>;
}

const PO_TONE: Record<PoStatus, keyof typeof TONE> = { DRAFT: "gray", ORDERED: "blue", RECEIVED: "green", CANCELLED: "red" };
export function PoStatusBadge({ status }: { status: PoStatus }) {
  return <Badge tone={PO_TONE[status]}>{PO_STATUS_LABEL[status]}</Badge>;
}

export function InvoiceStatusBadge({ status }: { status: keyof typeof INVOICE_STATUS_LABEL }) {
  const tone = status === "PAID" ? "green" : status === "VOID" ? "red" : "amber";
  return <Badge tone={tone}>{INVOICE_STATUS_LABEL[status]}</Badge>;
}

export function StockBadge({ isLow }: { isLow: boolean }) {
  return isLow ? <Badge tone="red">Sắp hết</Badge> : <Badge tone="green">Đủ hàng</Badge>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-medium text-blue-700 hover:underline">
      {children}
    </Link>
  );
}
