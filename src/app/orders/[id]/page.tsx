import Link from "next/link";
import {
  cancelOrderAction,
  completeOrderAction,
  confirmOrderAction,
  shipOrderAction,
} from "@/app/actions/orders";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, BTN, Card, InvoiceStatusBadge, OrderStatusBadge, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { formatUsd } from "@/domain/money";
import { UOM_LABEL } from "@/domain/uom";
import { CHANNEL_LABEL, formatDateTime } from "@/lib/format";
import { loadOr404 } from "@/lib/page-helpers";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { checkOrderAvailability, getOrder } from "@/server/services/order.service";

export const dynamic = "force-dynamic";

const NEXT_STEP = {
  DRAFT: "Bước tiếp: Sales xác nhận đơn để giữ hàng và sinh hoá đơn.",
  CONFIRMED: "Bước tiếp: Kho xuất hàng. Tồn kho thực chỉ bị trừ ở bước này.",
  SHIPPED: "Bước tiếp: Sales xác nhận đã thu tiền để hoàn tất đơn.",
  COMPLETED: "Đơn đã hoàn tất.",
  CANCELLED: "Đơn đã huỷ.",
} as const;

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const { order, items, invoice, customer } = await loadOr404((await params).id, (id) => getOrder(db, id));
  const [role, shortages] = await Promise.all([
    getRole(),
    order.status === "DRAFT" ? checkOrderAvailability(db, order.id) : Promise.resolve([]),
  ]);
  const canWrite = can(role, "order.write");
  const canShip = can(role, "order.ship");
  const hidden = { id: order.id };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Đơn ${order.orderNo}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span data-order-status={order.status}>
              <OrderStatusBadge status={order.status} />
            </span>
            <Badge tone="gray">{CHANNEL_LABEL[order.channel]}</Badge>
            <span>{NEXT_STEP[order.status]}</span>
          </span>
        }
      >
        {order.status === "DRAFT" && canWrite && (
          <>
            <ActionForm action={confirmOrderAction} hidden={hidden}>
              <SubmitButton name="confirm">Xác nhận đơn</SubmitButton>
            </ActionForm>
            <Link href={`/orders/${order.id}/edit`} className={BTN.secondary}>
              Sửa
            </Link>
          </>
        )}
        {order.status === "CONFIRMED" && canShip && (
          <ActionForm action={shipOrderAction} hidden={hidden}>
            <SubmitButton name="ship">Xuất kho</SubmitButton>
          </ActionForm>
        )}
        {order.status === "SHIPPED" && canWrite && (
          <ActionForm action={completeOrderAction} hidden={hidden}>
            <SubmitButton name="complete">Đã thu tiền, hoàn tất</SubmitButton>
          </ActionForm>
        )}
        {(order.status === "DRAFT" || order.status === "CONFIRMED") && canWrite && (
          <ActionForm action={cancelOrderAction} hidden={hidden}>
            <SubmitButton variant="danger" name="cancel" confirm={`Huỷ đơn ${order.orderNo}? Hàng đang giữ sẽ được nhả và hoá đơn (nếu có) bị huỷ.`}>
              Huỷ đơn
            </SubmitButton>
          </ActionForm>
        )}
      </PageHeader>

      {((order.status === "CONFIRMED" && !canShip) ||
        ((order.status === "DRAFT" || order.status === "SHIPPED") && !canWrite)) && (
        <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
          Vai trò {ROLE_LABEL[role]} không thao tác được bước này. Đổi vai trò ở góc trên bên phải để tiếp tục.
        </p>
      )}

      {shortages.length > 0 && (
        <div role="status" data-shortage className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Chưa đủ hàng để xác nhận đơn này:</p>
          <ul className="mt-1 list-disc pl-5">
            {shortages.map((s) => (
              <li key={s.productId}>
                {s.sku} · {s.name}: cần {s.required} lẻ, khả dụng {s.available} lẻ (thiếu {s.required - s.available}).
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Thông tin" className="lg:col-span-2">
          <dl className="grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-2 [&_dt]:text-slate-500">
            <div>
              <dt>Khách hàng</dt>
              <dd className="font-medium">{customer.name}</dd>
            </div>
            {order.platform && (
              <div>
                <dt>Sàn / mã đơn sàn</dt>
                <dd>
                  {order.platform} #{order.externalOrderId}
                </dd>
              </div>
            )}
            <div>
              <dt>Giao hàng (Ship to)</dt>
              <dd>{order.shipTo ?? "—"}</dd>
            </div>
            <div>
              <dt>Thanh toán (Bill to)</dt>
              <dd>{order.billTo ?? "—"}</dd>
            </div>
            {order.note && (
              <div className="sm:col-span-2">
                <dt>Ghi chú</dt>
                <dd>{order.note}</dd>
              </div>
            )}
          </dl>
        </Card>
        <Card title="Tiến trình">
          <dl className="space-y-2 p-4 text-sm [&_dt]:text-slate-500">
            <div className="flex justify-between gap-2">
              <dt>Tạo đơn</dt>
              <dd>{formatDateTime(order.createdAt)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Xác nhận</dt>
              <dd>{formatDateTime(order.confirmedAt)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Xuất kho</dt>
              <dd>{formatDateTime(order.shippedAt)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Hoàn tất</dt>
              <dd>{formatDateTime(order.completedAt)}</dd>
            </div>
            {order.cancelledAt && (
              <div className="flex justify-between gap-2">
                <dt>Huỷ</dt>
                <dd>{formatDateTime(order.cancelledAt)}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <dt>Hoá đơn</dt>
              <dd data-invoice-status={invoice?.status ?? "NONE"}>
                {invoice ? (
                  <span className="flex items-center gap-2">
                    <TextLink href={`/invoices/${invoice.id}`}>{invoice.invoiceNo}</TextLink>
                    <InvoiceStatusBadge status={invoice.status} />
                  </span>
                ) : (
                  "Chưa có (sinh khi xác nhận)"
                )}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title="Dòng hàng">
        <TableWrap>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Sản phẩm</th>
              <th className="text-right">Số lượng</th>
              <th className="text-right">Quy đổi (lẻ)</th>
              <th className="text-right">Đơn giá</th>
              <th className="text-right">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="font-mono">
                  <TextLink href={`/inventory/${i.productId}`}>{i.skuSnapshot}</TextLink>
                </td>
                <td>{i.nameSnapshot}</td>
                <td className="whitespace-nowrap text-right tabular-nums">
                  {i.qty} {UOM_LABEL[i.uom]}
                </td>
                <td className="text-right tabular-nums">{i.qtyBase}</td>
                <td className="text-right tabular-nums">{formatUsd(i.unitPriceCents)}</td>
                <td className="text-right tabular-nums">{formatUsd(i.lineTotalCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold">
              <td colSpan={5} className="text-right">
                Tổng cộng
              </td>
              <td className="text-right tabular-nums" data-order-total>
                {formatUsd(order.totalCents)}
              </td>
            </tr>
          </tfoot>
        </TableWrap>
      </Card>
    </div>
  );
}
