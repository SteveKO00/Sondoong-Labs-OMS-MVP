import Link from "next/link";
import { savePoAction } from "@/app/actions/purchase";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { LinesEditor } from "@/components/lines-editor";
import { BTN, Card, Field, INPUT, PageHeader } from "@/components/ui";
import { loadEditorProducts } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { listSuppliers } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function NewPurchaseOrderPage() {
  const db = getDb();
  const [products, suppliers] = await Promise.all([loadEditorProducts(db), listSuppliers(db)]);
  return (
    <div>
      <PageHeader title="Tạo đơn nhập hàng" subtitle="Đơn lưu ở trạng thái nháp; tồn kho chỉ tăng khi nhận hàng." />
      <ActionForm action={savePoAction} className="space-y-4">
        <Card title="Thông tin">
          <div className="grid gap-3 p-4 sm:grid-cols-3">
            <Field label="Nhà cung cấp">
              <select name="supplierId" className={INPUT} defaultValue="">
                <option value="">Chọn nhà cung cấp…</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ngày dự kiến về">
              <input type="date" name="expectedDate" className={INPUT} />
            </Field>
            <Field label="Ghi chú">
              <input name="note" className={INPUT} />
            </Field>
          </div>
        </Card>
        <Card title="Dòng hàng">
          <div className="p-4">
            <LinesEditor products={products} mode="purchase" />
          </div>
        </Card>
        <div className="flex gap-2">
          <SubmitButton name="save-po">Lưu đơn nhập nháp</SubmitButton>
          <Link href="/purchase-orders" className={BTN.secondary}>
            Quay lại
          </Link>
        </div>
      </ActionForm>
    </div>
  );
}
