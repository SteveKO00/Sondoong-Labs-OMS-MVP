import { SuggestPoForm } from "@/components/suggest-po-form";
import { BTN, Card, INPUT, PageHeader, StockBadge, TableWrap, TextLink } from "@/components/ui";
import { formatBaseQty } from "@/domain/uom";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listSuppliers } from "@/server/services/catalog.service";
import { listStock } from "@/server/services/inventory.service";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const db = getDb();
  const [role, stock, suppliers] = await Promise.all([getRole(), listStock(db), listSuppliers(db)]);
  const low = stock.filter((r) => r.isLow);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Tồn kho"
        subtitle={`${stock.length} sản phẩm, ${low.length} sắp hết hàng. Số lượng tính theo đơn vị lẻ; khả dụng = tồn thực − đang giữ.`}
      >
        <form action="/inventory/export" method="get" className="flex flex-wrap items-end gap-2 text-sm" data-form="export-ledger">
          <label className="flex flex-col text-xs text-slate-600">
            Từ ngày
            <input type="date" name="from" className={INPUT} />
          </label>
          <label className="flex flex-col text-xs text-slate-600">
            Đến ngày
            <input type="date" name="to" className={INPUT} />
          </label>
          <button type="submit" className={BTN.secondary} data-action="export-ledger">
            Xuất sổ kho (Excel/CSV)
          </button>
        </form>
      </PageHeader>
      <Card title="Sắp hết hàng">
        <SuggestPoForm low={low} suppliers={suppliers} canCreate={can(role, "po.write")} />
      </Card>
      <Card title="Tất cả sản phẩm">
        <TableWrap>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Sản phẩm</th>
              <th>Quy cách</th>
              <th className="text-right">Tồn thực</th>
              <th className="text-right">Đang giữ</th>
              <th className="text-right">Khả dụng</th>
              <th>Quy đổi khả dụng</th>
              <th className="text-right">Đang về</th>
              <th className="text-right">Ngưỡng</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {stock.map((r) => (
              <tr key={r.productId} data-sku={r.sku}>
                <td className="font-mono">
                  <TextLink href={`/inventory/${r.productId}`}>{r.sku}</TextLink>
                </td>
                <td>{r.name}</td>
                <td className="whitespace-nowrap text-slate-600">{r.specText}</td>
                <td className="text-right tabular-nums" data-col="onHand">{r.onHand}</td>
                <td className="text-right tabular-nums" data-col="reserved">{r.reserved}</td>
                <td className="text-right font-medium tabular-nums" data-col="available">{r.available}</td>
                <td className="whitespace-nowrap text-slate-600">{formatBaseQty(r.available, r.uoms)}</td>
                <td className="text-right tabular-nums" data-col="incoming">{r.incoming || "—"}</td>
                <td className="text-right tabular-nums">{r.reorderLevel}</td>
                <td data-col="flag">
                  <StockBadge isLow={r.isLow} />
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
