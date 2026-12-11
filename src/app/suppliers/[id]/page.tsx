import { saveSupplierAction } from "@/app/actions/partners";
import { SUPPLIER_FIELDS, PartnerForm } from "@/components/partner-form";
import { PageHeader } from "@/components/ui";
import { loadOr404 } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { getSupplier } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const c = await loadOr404((await params).id, (id) => getSupplier(db, id));
  return (
    <div>
      <PageHeader title={`Sửa nhà cung cấp ${c.code}`} subtitle={c.name} />
      <PartnerForm action={saveSupplierAction} fields={SUPPLIER_FIELDS} value={c} backHref="/suppliers" title="Thông tin nhà cung cấp" />
    </div>
  );
}
