import { saveSupplierAction } from "@/app/actions/partners";
import { SUPPLIER_FIELDS, PartnerForm } from "@/components/partner-form";
import { Badge, Card, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listAllSuppliers } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const [role, suppliers] = await Promise.all([getRole(), listAllSuppliers(getDb())]);
  const canWrite = can(role, "po.write");
  return (
    <div className="space-y-4">
      <PageHeader title="Nhà cung cấp" subtitle="Nhà cung cấp ngừng giao dịch không hiện trong form đơn nhập." />
      {canWrite && (
        <PartnerForm action={saveSupplierAction} fields={SUPPLIER_FIELDS} backHref="/purchase-orders" title="Thêm nhà cung cấp" />
      )}
      <Card title="Danh sách">
        <TableWrap>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>Liên hệ</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((c) => (
              <tr key={c.id} data-supplier-code={c.code}>
                <td className="font-mono">{canWrite ? <TextLink href={`/suppliers/${c.id}`}>{c.code}</TextLink> : c.code}</td>
                <td>{c.name}</td>
                <td>{c.contact}</td>
                <td>{c.isActive ? <Badge tone="green">Đang giao dịch</Badge> : <Badge tone="gray">Ngừng</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
