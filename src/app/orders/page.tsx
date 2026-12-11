import Link from "next/link";
import { BTN, Card, Empty, OrderStatusBadge, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { formatUsd } from "@/domain/money";
import { ORDER_STATUS_LABEL, ORDER_STATUSES, type OrderStatus } from "@/domain/order-status";
import { CHANNEL_LABEL, formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listOrders } from "@/server/services/order.service";

export const dynamic = "force-dynamic";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: rawStatus } = await searchParams;
  const status = ORDER_STATUSES.find((s) => s === rawStatus) as OrderStatus | undefined;
  const [role, orders] = await Promise.all([getRole(), listOrders(getDb(), { status })]);
  const tabs: { label: string; href: string; active: boolean }[] = [
    { label: "Tất cả", href: "/orders", active: !status },
    ...ORDER_STATUSES.map((s) => ({ label: ORDER_STATUS_LABEL[s], href: `/orders?status=${s}`, active: s === status })),
  ];
  return (
    <div>
      <PageHeader title="Đơn bán" subtitle={`${orders.length} đơn`}>
        {can(role, "order.write") && (
          <>
            <Link href="/orders/new?channel=ECOMMERCE" className={BTN.secondary}>
              Nhập đơn sàn
            </Link>
            <Link href="/orders/new" className={BTN.primary}>
              Tạo đơn sỉ
            </Link>
          </>
        )}
      </PageHeader>
      <div className="mb-3 flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-sm ${
              t.active ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      <Card>
        {orders.length === 0 ? (
          <Empty>Không có đơn nào.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Kênh</th>
                <th>Khách hàng</th>
                <th>Ngày tạo</th>
                <th className="text-right">Tổng tiền</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono">
                    <TextLink href={`/orders/${o.id}`}>{o.orderNo}</TextLink>
                  </td>
                  <td>
                    {CHANNEL_LABEL[o.channel]}
                    {o.platform && <span className="block text-xs text-slate-500">{o.platform} #{o.externalOrderId}</span>}
                  </td>
                  <td>{o.customerName}</td>
                  <td className="whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                  <td className="text-right tabular-nums">{formatUsd(o.totalCents)}</td>
                  <td>
                    <OrderStatusBadge status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
