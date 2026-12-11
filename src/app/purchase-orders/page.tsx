import Link from "next/link";
import { BTN, Card, Empty, PageHeader, PoStatusBadge, TableWrap, TextLink } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listPurchaseOrders } from "@/server/services/purchase.service";

export const dynamic = "force-dynamic";

export default async function PurchaseOrdersPage() {
  const [role, pos] = await Promise.all([getRole(), listPurchaseOrders(getDb())]);
  return (
    <div>
      <PageHeader title="Đơn nhập hàng" subtitle="Tồn kho chỉ tăng khi đơn nhập được nhận hàng.">
        {can(role, "po.write") && (
          <Link href="/purchase-orders/new" className={BTN.primary}>
            Tạo đơn nhập
          </Link>
        )}
      </PageHeader>
      <Card>
        {pos.length === 0 ? (
          <Empty>Chưa có đơn nhập.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th>Mã đơn nhập</th>
                <th>Nhà cung cấp</th>
                <th className="text-right">Số dòng</th>
                <th>Ngày tạo</th>
                <th>Dự kiến về</th>
                <th>Ngày nhận</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {pos.map((p) => (
                <tr key={p.id}>
                  <td className="font-mono">
                    <TextLink href={`/purchase-orders/${p.id}`}>{p.poNo}</TextLink>
                  </td>
                  <td>{p.supplierName}</td>
                  <td className="text-right tabular-nums">{p.lineCount}</td>
                  <td>{formatDate(p.createdAt)}</td>
                  <td>{formatDate(p.expectedDate)}</td>
                  <td>{formatDate(p.receivedAt)}</td>
                  <td>
                    <PoStatusBadge status={p.status} />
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
