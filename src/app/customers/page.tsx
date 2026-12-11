import { saveCustomerAction } from "@/app/actions/partners";
import { CUSTOMER_FIELDS, PartnerForm } from "@/components/partner-form";
import { Badge, Card, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listCustomers } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const [role, customers] = await Promise.all([getRole(), listCustomers(getDb(), "WHOLESALE")]);
  const canWrite = can(role, "order.write");
  return (
    <div className="space-y-4">
      <PageHeader title="Khách sỉ" subtitle="Người mua trên sàn được tạo tự động khi nhập đơn sàn." />
      {canWrite && (
        <PartnerForm action={saveCustomerAction} fields={CUSTOMER_FIELDS} backHref="/orders" title="Thêm khách sỉ" />
      )}
      <Card title="Danh sách">
        <TableWrap>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>Điện thoại</th>
              <th>Địa chỉ</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} data-customer-code={c.code}>
                <td className="font-mono">{canWrite ? <TextLink href={`/customers/${c.id}`}>{c.code}</TextLink> : c.code}</td>
                <td>{c.name}</td>
                <td>{c.phone}</td>
                <td>{c.address}</td>
                <td>{c.isActive ? <Badge tone="green">Đang giao dịch</Badge> : <Badge tone="gray">Ngừng</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
