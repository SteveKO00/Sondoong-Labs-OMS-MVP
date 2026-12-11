import { suggestPoAction } from "@/app/actions/purchase";
import { formatBaseQty } from "@/domain/uom";
import type { StockRow } from "@/server/services/inventory.service";
import { ActionForm, SubmitButton } from "./action-form";
import { Empty, INPUT, TableWrap, TextLink } from "./ui";

/** Danh sách SKU sắp hết hàng kèm nút tạo đơn nhập đề xuất. */
export function SuggestPoForm({
  low,
  suppliers,
  canCreate,
}: {
  low: StockRow[];
  suppliers: { id: number; name: string }[];
  canCreate: boolean;
}) {
  if (low.length === 0) return <Empty>Không có sản phẩm nào sắp hết hàng.</Empty>;
  return (
    <ActionForm action={suggestPoAction}>
      <TableWrap>
        <thead>
          <tr>
            {canCreate && <th className="w-8" />}
            <th>SKU</th>
            <th>Sản phẩm</th>
            <th className="text-right">Khả dụng</th>
            <th className="text-right">Ngưỡng</th>
            <th className="text-right">Đang về</th>
            <th>Gợi ý nhập</th>
          </tr>
        </thead>
        <tbody>
          {low.map((r) => {
            const carton = r.uoms.find((u) => u.uom === "CARTON");
            const cartons = carton ? Math.ceil(r.reorderQty / carton.factorToBase) : 0;
            return (
              <tr key={r.productId} data-low-sku={r.sku}>
                {canCreate && (
                  <td>
                    <input
                      type="checkbox"
                      name="productId"
                      value={r.productId}
                      defaultChecked={r.incoming === 0}
                      aria-label={`Chọn ${r.sku}`}
                    />
                  </td>
                )}
                <td className="font-mono">
                  <TextLink href={`/inventory/${r.productId}`}>{r.sku}</TextLink>
                </td>
                <td>{r.name}</td>
                <td className="text-right font-medium tabular-nums text-red-700">{r.available}</td>
                <td className="text-right tabular-nums">{r.reorderLevel}</td>
                <td className="text-right tabular-nums">{r.incoming > 0 ? formatBaseQty(r.incoming, r.uoms) : "—"}</td>
                <td>{cartons} thùng</td>
              </tr>
            );
          })}
        </tbody>
      </TableWrap>
      {canCreate && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-4 py-3">
          <select name="supplierId" className={`${INPUT} max-w-60`} aria-label="Nhà cung cấp" defaultValue="">
            <option value="">Chọn nhà cung cấp…</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <SubmitButton name="suggest-po">Tạo đơn nhập đề xuất</SubmitButton>
          <span className="text-xs text-slate-500">SKU đã có hàng đang về mặc định không được chọn.</span>
        </div>
      )}
    </ActionForm>
  );
}
