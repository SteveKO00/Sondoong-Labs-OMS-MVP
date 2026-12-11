import { Card, Empty, InvoiceStatusBadge, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { formatUsd } from "@/domain/money";
import { CHANNEL_LABEL, formatDate } from "@/lib/format";
import { getDb } from "@/server/db/client";
import { listInvoices } from "@/server/services/invoice.service";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const invoices = await listInvoices(getDb());
  return (
    <div>
      <PageHeader title="Hoá đơn" subtitle="Mỗi đơn đã xác nhận có đúng 1 hoá đơn, bất kể kênh bán." />
      <Card>
        {invoices.length === 0 ? (
          <Empty>Chưa có hoá đơn.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th>Số hoá đơn</th>
                <th>Đơn bán</th>
                <th>Kênh</th>
                <th>Khách hàng</th>
                <th>Ngày phát hành</th>
                <th className="text-right">Tổng tiền</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="font-mono">
                    <TextLink href={`/invoices/${i.id}`}>{i.invoiceNo}</TextLink>
                  </td>
                  <td className="font-mono">
                    <TextLink href={`/orders/${i.orderId}`}>{i.orderNo}</TextLink>
                  </td>
                  <td>{CHANNEL_LABEL[i.channel]}</td>
                  <td>{i.customerName}</td>
                  <td>{formatDate(i.issuedAt)}</td>
                  <td className="text-right tabular-nums">{formatUsd(i.totalCents)}</td>
                  <td>
                    <InvoiceStatusBadge status={i.status} />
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
