import { adjustStockAction } from "@/app/actions/inventory";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, INPUT, PageHeader, StockBadge, TableWrap, TextLink } from "@/components/ui";
import { formatBaseQty, UOM_LABEL } from "@/domain/uom";
import { formatDateTime, MOVEMENT_LABEL } from "@/lib/format";
import { loadOr404 } from "@/lib/page-helpers";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { getProduct } from "@/server/services/catalog.service";
import { listMovements, listStock } from "@/server/services/inventory.service";

export const dynamic = "force-dynamic";

export default async function StockLedgerPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const product = await loadOr404((await params).id, (id) => getProduct(db, id));
  const [role, stock, movements] = await Promise.all([
    getRole(),
    listStock(db),
    listMovements(db, { productId: product.id }),
  ]);
  const row = stock.find((r) => r.productId === product.id);
  const stats = row
    ? [
        { label: "Tồn thực", value: row.onHand, key: "onHand" },
        { label: "Đang giữ cho đơn", value: row.reserved, key: "reserved" },
        { label: "Khả dụng", value: row.available, key: "available" },
        { label: "Đang về", value: row.incoming, key: "incoming" },
      ]
    : [];
  return (
    <div className="space-y-4">
      <PageHeader
        title={`${product.sku} · ${product.name}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {row && <StockBadge isLow={row.isLow} />}
            <span>
              {product.specText} · Ngưỡng cảnh báo {product.reorderLevel} lẻ
              {!product.isActive && " · Đã ngừng kinh doanh"}
            </span>
          </span>
        }
      />
      {row && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.key} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-2xl font-semibold tabular-nums" data-stock={s.key}>
                {s.value}
              </div>
              <div className="mt-1 text-sm text-slate-600">{s.label}</div>
              <div className="text-xs text-slate-500">{formatBaseQty(Math.max(s.value, 0), row.uoms)}</div>
            </div>
          ))}
        </div>
      )}
      {can(role, "stock.adjust") && (
        <Card title="Điều chỉnh tồn kho">
          <ActionForm action={adjustStockAction} hidden={{ productId: product.id }} className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Loại">
                <select name="kind" className={INPUT} defaultValue="DECREASE">
                  <option value="INCREASE">Kiểm kê: tăng</option>
                  <option value="DECREASE">Kiểm kê: giảm</option>
                  <option value="DAMAGE">Hàng huỷ</option>
                </select>
              </Field>
              <Field label="Số lượng">
                <input name="qty" className={INPUT} inputMode="numeric" defaultValue="1" />
              </Field>
              <Field label="Đơn vị">
                <select name="uom" className={INPUT} defaultValue="UNIT">
                  {product.uoms.map((u) => (
                    <option key={u.uom} value={u.uom}>
                      {UOM_LABEL[u.uom]} ({u.factorToBase})
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Lý do (bắt buộc)">
                  <input name="note" className={INPUT} placeholder="Ví dụ: kiểm kê cuối tháng, hàng móp" />
                </Field>
              </div>
            </div>
            <div className="mt-3">
              <SubmitButton name="adjust">Ghi điều chỉnh</SubmitButton>
            </div>
          </ActionForm>
        </Card>
      )}
      <Card title="Sổ kho (Stock Ledger)">
        <TableWrap>
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Loại</th>
              <th className="text-right">Thay đổi</th>
              <th className="text-right">Tồn sau</th>
              <th>Chứng từ</th>
              <th>Ghi chú</th>
              <th>Người ghi</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id} data-move={m.type}>
                <td className="whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                <td>{MOVEMENT_LABEL[m.type]}</td>
                <td className={`text-right tabular-nums ${m.qtyDelta < 0 ? "text-red-700" : "text-emerald-700"}`} data-col="delta">
                  {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                </td>
                <td className="text-right tabular-nums">{m.balanceAfter}</td>
                <td>
                  {m.refType === "SALES_ORDER" && m.refId && <TextLink href={`/orders/${m.refId}`}>Đơn bán</TextLink>}
                  {m.refType === "PURCHASE_ORDER" && m.refId && (
                    <TextLink href={`/purchase-orders/${m.refId}`}>Đơn nhập</TextLink>
                  )}
                  {m.refType === "MANUAL" && "—"}
                </td>
                <td className="text-slate-600" data-col="note">{m.note}</td>
                <td className="text-slate-600">{m.createdBy ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
