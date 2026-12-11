import Link from "next/link";
import { SuggestPoForm } from "@/components/suggest-po-form";
import { Card, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { formatDateTime, MOVEMENT_LABEL } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listSuppliers } from "@/server/services/catalog.service";
import { listLowStock, listMovements } from "@/server/services/inventory.service";
import { countOrdersByStatus } from "@/server/services/order.service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const db = getDb();
  const [role, counts, low, suppliers, movements] = await Promise.all([
    getRole(),
    countOrdersByStatus(db),
    listLowStock(db),
    listSuppliers(db),
    listMovements(db, { limit: 8 }),
  ]);
  const stats = [
    { label: "Đơn nháp chờ xác nhận", value: counts.DRAFT, href: "/orders?status=DRAFT" },
    { label: "Đơn chờ xuất kho", value: counts.CONFIRMED, href: "/orders?status=CONFIRMED" },
    { label: "Đơn chờ thu tiền", value: counts.SHIPPED, href: "/orders?status=SHIPPED" },
    { label: "SKU sắp hết hàng", value: low.length, href: "/inventory" },
  ];
  return (
    <div className="space-y-4">
      <PageHeader title="Tổng quan" subtitle="Việc cần xử lý hôm nay" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400">
            <div className="text-2xl font-semibold tabular-nums" data-stat={s.href}>
              {s.value}
            </div>
            <div className="mt-1 text-sm text-slate-600">{s.label}</div>
          </Link>
        ))}
      </div>
      <Card title="Sắp hết hàng">
        <SuggestPoForm low={low} suppliers={suppliers} canCreate={can(role, "po.write")} />
      </Card>
      <Card title="Biến động kho gần đây">
        <TableWrap>
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>SKU</th>
              <th>Loại</th>
              <th className="text-right">Thay đổi</th>
              <th className="text-right">Tồn sau</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id}>
                <td className="whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                <td className="font-mono">
                  <TextLink href={`/inventory/${m.productId}`}>{m.sku}</TextLink>
                </td>
                <td>{MOVEMENT_LABEL[m.type]}</td>
                <td className={`text-right tabular-nums ${m.qtyDelta < 0 ? "text-red-700" : "text-emerald-700"}`}>
                  {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                </td>
                <td className="text-right tabular-nums">{m.balanceAfter}</td>
                <td className="text-slate-600">{m.note}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
