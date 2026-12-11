import { saveCustomerAction } from "@/app/actions/partners";
import { CUSTOMER_FIELDS, PartnerForm } from "@/components/partner-form";
import { PageHeader } from "@/components/ui";
import { loadOr404 } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { getCustomer } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const c = await loadOr404((await params).id, (id) => getCustomer(db, id));
  return (
    <div>
      <PageHeader title={`Sửa khách ${c.code}`} subtitle={c.name} />
      <PartnerForm action={saveCustomerAction} fields={CUSTOMER_FIELDS} value={c} backHref="/customers" title="Thông tin khách" />
    </div>
  );
}
