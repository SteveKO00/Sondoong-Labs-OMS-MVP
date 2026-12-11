import { cancelPoAction, placePoAction, receivePoAction } from "@/app/actions/purchase";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, INPUT, PageHeader, PoStatusBadge, TableWrap, TextLink } from "@/components/ui";
import { UOM_LABEL } from "@/domain/uom";
import { formatDate, formatDateTime } from "@/lib/format";
import { loadOr404 } from "@/lib/page-helpers";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { getPurchaseOrder } from "@/server/services/purchase.service";

export const dynamic = "force-dynamic";

const NEXT_STEP = {
  DRAFT: "Bước tiếp: gửi đơn cho nhà cung cấp (Đặt hàng).",
  ORDERED: "Hàng đang về. Khi hàng tới, nhập số thực nhận rồi bấm Nhận hàng.",
  RECEIVED: "Đã nhận hàng và cộng tồn kho.",
  CANCELLED: "Đơn nhập đã huỷ.",
} as const;

export default async function PurchaseOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const [{ po, items, supplier }, role] = await Promise.all([
    loadOr404((await params).id, (id) => getPurchaseOrder(db, id)),
    getRole(),
  ]);
  const canWrite = can(role, "po.write");
  const hidden = { id: po.id };
  const receiving = po.status === "ORDERED" && canWrite;

  const table = (
    <TableWrap>
      <thead>
        <tr>
          <th>SKU</th>
          <th>Sản phẩm</th>
          <th className="text-right">Số đặt</th>
          <th className="text-right">Quy đổi (lẻ)</th>
          <th className="text-right">Pallet</th>
          <th className="text-right">{receiving ? "Số thực nhận" : "Đã nhận"}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i.id} data-po-sku={i.sku}>
            <td className="font-mono">
              <TextLink href={`/inventory/${i.productId}`}>{i.sku}</TextLink>
            </td>
            <td>{i.name}</td>
            <td className="whitespace-nowrap text-right tabular-nums">
              {i.qtyOrdered} {UOM_LABEL[i.uom]}
            </td>
            <td className="text-right tabular-nums">{i.qtyOrdered * i.factorSnapshot}</td>
            <td className="text-right tabular-nums">{i.palletCount ?? "—"}</td>
            <td className="text-right tabular-nums">
              {receiving ? (
                <span className="inline-flex items-center justify-end gap-1">
                  <input
                    name={`recv_${i.id}`}
                    aria-label={`Số thực nhận ${i.sku}`}
                    defaultValue={i.qtyOrdered}
                    inputMode="numeric"
                    className={`${INPUT} w-20 text-right`}
                  />
                  {UOM_LABEL[i.uom]}
                </span>
              ) : i.qtyReceived === null ? (
                "—"
              ) : (
                <span className={i.qtyReceived !== i.qtyOrdered ? "font-medium text-amber-700" : ""}>
                  {i.qtyReceived} {UOM_LABEL[i.uom]}
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Đơn nhập ${po.poNo}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span data-po-status={po.status}>
              <PoStatusBadge status={po.status} />
            </span>
            <span>{NEXT_STEP[po.status]}</span>
          </span>
        }
      >
        {po.status === "DRAFT" && canWrite && (
          <ActionForm action={placePoAction} hidden={hidden}>
            <SubmitButton name="place">Đặt hàng</SubmitButton>
          </ActionForm>
        )}
        {(po.status === "DRAFT" || po.status === "ORDERED") && canWrite && (
          <ActionForm action={cancelPoAction} hidden={hidden}>
            <SubmitButton variant="danger" name="cancel" confirm={`Huỷ đơn nhập ${po.poNo}?`}>
              Huỷ đơn nhập
            </SubmitButton>
          </ActionForm>
        )}
      </PageHeader>

      {!canWrite && (po.status === "DRAFT" || po.status === "ORDERED") && (
        <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
          Vai trò {ROLE_LABEL[role]} không thao tác được đơn nhập. Đổi sang Kho hoặc Admin để tiếp tục.
        </p>
      )}

      <Card title="Thông tin">
        <dl className="grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-4 [&_dt]:text-slate-500">
          <div>
            <dt>Nhà cung cấp</dt>
            <dd className="font-medium">{supplier.name}</dd>
          </div>
          <div>
            <dt>Ngày tạo</dt>
            <dd>{formatDateTime(po.createdAt)}</dd>
          </div>
          <div>
            <dt>Dự kiến về</dt>
            <dd>{formatDate(po.expectedDate)}</dd>
          </div>
          <div>
            <dt>Ngày nhận</dt>
            <dd>{formatDateTime(po.receivedAt)}</dd>
          </div>
          {po.note && (
            <div className="sm:col-span-4">
              <dt>Ghi chú</dt>
              <dd>{po.note}</dd>
            </div>
          )}
        </dl>
      </Card>

      <Card title="Dòng hàng">
        {receiving ? (
          <ActionForm action={receivePoAction} hidden={hidden}>
            {table}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-4 py-3">
              <SubmitButton name="receive">Nhận hàng</SubmitButton>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="allowOverReceive" data-field="allow-over-receive" />
                Xác nhận nhận vượt số đặt
              </label>
              <span className="text-xs text-slate-500">
                Nhận 1 lần. Nhập 0 cho dòng không về; nhận nhiều hơn số đặt phải tick xác nhận.
              </span>
            </div>
          </ActionForm>
        ) : (
          table
        )}
      </Card>
    </div>
  );
}
