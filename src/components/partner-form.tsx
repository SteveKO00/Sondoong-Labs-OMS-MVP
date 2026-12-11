import Link from "next/link";
import type { ActionState } from "@/app/actions/_run";
import { ActionForm, SubmitButton } from "./action-form";
import { BTN, Card, Field, INPUT } from "./ui";

type FieldDef = { name: string; label: string; hint?: string };

/** Form tạo / sửa khách sỉ hoặc nhà cung cấp. */
export function PartnerForm({
  action,
  fields,
  value,
  backHref,
  title,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  fields: FieldDef[];
  value?: { id: number; code: string; isActive: boolean } & Record<string, unknown>;
  backHref: string;
  title: string;
}) {
  return (
    <ActionForm action={action} hidden={value ? { id: value.id } : undefined}>
      <Card title={title}>
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <Field label="Mã" hint={value ? "Không sửa được." : "Ví dụ: C-004"}>
            <input name="code" className={INPUT} defaultValue={value?.code} disabled={!!value} data-field="code" />
          </Field>
          {fields.map((f) => (
            <Field key={f.name} label={f.label} hint={f.hint}>
              <input name={f.name} className={INPUT} defaultValue={String(value?.[f.name] ?? "")} data-field={f.name} />
            </Field>
          ))}
          {value && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={value.isActive} /> Đang giao dịch
            </label>
          )}
        </div>
        <div className="flex gap-2 border-t border-slate-200 px-4 py-3">
          <SubmitButton name="save-partner">Lưu</SubmitButton>
          <Link href={backHref} className={BTN.secondary}>
            Quay lại
          </Link>
        </div>
      </Card>
    </ActionForm>
  );
}

export const CUSTOMER_FIELDS: FieldDef[] = [
  { name: "name", label: "Tên khách hàng" },
  { name: "phone", label: "Điện thoại" },
  { name: "address", label: "Địa chỉ", hint: "Dùng làm Bill to / Ship to mặc định khi lên đơn." },
];

export const SUPPLIER_FIELDS: FieldDef[] = [
  { name: "name", label: "Tên nhà cung cấp" },
  { name: "contact", label: "Liên hệ", hint: "Email hoặc điện thoại." },
];
