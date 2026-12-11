import Link from "next/link";
import { saveProductAction } from "@/app/actions/products";
import { centsToInput } from "@/domain/money";
import { UOM_LABEL } from "@/domain/uom";
import type { ProductWithUoms } from "@/server/services/catalog.service";
import { ActionForm, SubmitButton } from "./action-form";
import { BTN, Card, Field, INPUT } from "./ui";

export function ProductForm({ product }: { product?: ProductWithUoms }) {
  return (
    <ActionForm action={saveProductAction} className="space-y-4" hidden={product ? { productId: product.id } : undefined}>
      <Card title="Thông tin chung">
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <Field label="Mã SKU">
            <input name="sku" className={INPUT} defaultValue={product?.sku} disabled={!!product} />
          </Field>
          <Field label="Tên sản phẩm">
            <input name="name" className={INPUT} defaultValue={product?.name} />
          </Field>
          <Field label="Tên tiếng Việt">
            <input name="nameVi" className={INPUT} defaultValue={product?.nameVi ?? ""} />
          </Field>
          <Field label="Thương hiệu">
            <input name="brand" className={INPUT} defaultValue={product?.brand ?? ""} />
          </Field>
          <Field label="Quy cách" hint="Ví dụ: 320ML x 24">
            <input name="specText" className={INPUT} defaultValue={product?.specText ?? ""} />
          </Field>
        </div>
      </Card>
      <Card title="Đơn vị và giá (USD)">
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {product ? (
            product.uoms.map((u) => (
              <Field key={u.uom} label={`Giá ${UOM_LABEL[u.uom]}`} hint={`1 ${UOM_LABEL[u.uom]} = ${u.factorToBase} lẻ (không sửa được)`}>
                <input name={`price_${u.uom}`} className={INPUT} defaultValue={centsToInput(u.priceCents)} inputMode="decimal" />
              </Field>
            ))
          ) : (
            <>
              <Field label="Giá lẻ">
                <input name="price_UNIT" className={INPUT} inputMode="decimal" />
              </Field>
              <Field label="Số lẻ mỗi thùng">
                <input name="unitsPerCarton" className={INPUT} inputMode="numeric" />
              </Field>
              <Field label="Giá thùng">
                <input name="price_CARTON" className={INPUT} inputMode="decimal" />
              </Field>
              <Field label="Số lẻ mỗi lốc" hint="Để trống nếu không bán theo lốc.">
                <input name="unitsPerPack" className={INPUT} inputMode="numeric" />
              </Field>
              <Field label="Giá lốc">
                <input name="price_PACK" className={INPUT} inputMode="decimal" />
              </Field>
            </>
          )}
        </div>
        {!product && (
          <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
            Quy cách đóng gói không sửa được sau khi tạo, để các đơn cũ không bị lệch quy đổi. Sản phẩm mới có tồn 0; nhập
            tồn đầu bằng điều chỉnh kho hoặc đơn nhập.
          </p>
        )}
      </Card>
      <Card title="Cảnh báo tồn kho (theo đơn vị lẻ)">
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          <Field label="Ngưỡng cảnh báo" hint="Gắn cờ sắp hết khi khả dụng ≤ ngưỡng.">
            <input name="reorderLevel" className={INPUT} inputMode="numeric" defaultValue={product?.reorderLevel ?? 0} />
          </Field>
          <Field label="Số lượng nhập gợi ý">
            <input name="reorderQty" className={INPUT} inputMode="numeric" defaultValue={product?.reorderQty ?? 0} />
          </Field>
          {product && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={product.isActive} />
              Đang kinh doanh
            </label>
          )}
        </div>
      </Card>
      <div className="flex gap-2">
        <SubmitButton name="save-product">{product ? "Lưu thay đổi" : "Tạo sản phẩm"}</SubmitButton>
        <Link href="/products" className={BTN.secondary}>
          Quay lại
        </Link>
      </div>
    </ActionForm>
  );
}
