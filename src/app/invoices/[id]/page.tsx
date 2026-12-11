import Link from "next/link";
import { PrintButton } from "@/components/print-button";
import { BTN, InvoiceStatusBadge } from "@/components/ui";
import { formatUsd } from "@/domain/money";
import { UOM_LABEL } from "@/domain/uom";
import { formatDate, SELLER } from "@/lib/format";
import { loadOr404 } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { getInvoice } from "@/server/services/invoice.service";

export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const { invoice, order, customer, items } = await loadOr404((await params).id, (id) => getInvoice(db, id));
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3 flex items-center justify-between print:hidden">
        <Link href={`/orders/${order.id}`} className={BTN.secondary}>
          ← Đơn {order.orderNo}
        </Link>
        <PrintButton />
      </div>
      <article className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 print:border-0 print:p-0" data-invoice>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
          <div>
            <p className="text-lg font-bold">{SELLER.name}</p>
            <p className="text-sm text-slate-600">{SELLER.address}</p>
            <p className="text-sm text-slate-600">{SELLER.phone}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold tracking-wide">INVOICE</p>
            <p className="font-mono text-sm">{invoice.invoiceNo}</p>
            <div className="mt-1">
              <InvoiceStatusBadge status={invoice.status} />
            </div>
          </div>
        </header>
        <dl className="grid gap-4 border-b border-slate-200 py-4 text-sm sm:grid-cols-3 [&_dt]:font-semibold">
          <div>
            <dt>Bill to</dt>
            <dd>{customer.name}</dd>
            <dd className="text-slate-600">{order.billTo}</dd>
          </div>
          <div>
            <dt>Ship to</dt>
            <dd>{customer.name}</dd>
            <dd className="text-slate-600">{order.shipTo}</dd>
          </div>
          <div>
            <dt>Order #</dt>
            <dd className="font-mono">{order.orderNo}</dd>
            {order.platform && (
              <dd className="text-slate-600">
                {order.platform} #{order.externalOrderId}
              </dd>
            )}
            <dt className="mt-2">Invoice date</dt>
            <dd>{formatDate(invoice.issuedAt)}</dd>
            {invoice.paidAt && (
              <>
                <dt className="mt-2">Paid</dt>
                <dd>{formatDate(invoice.paidAt)}</dd>
              </>
            )}
          </div>
        </dl>
        <table className="mt-4 w-full text-sm [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2 [&_th]:text-left">
          <thead className="bg-slate-100">
            <tr>
              <th>Qty</th>
              <th>Item number</th>
              <th>Description</th>
              <th className="text-right">Unit price</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-slate-100">
                <td className="whitespace-nowrap">
                  {i.qty} {UOM_LABEL[i.uom]}
                </td>
                <td className="font-mono">{i.skuSnapshot}</td>
                <td>{i.nameSnapshot}</td>
                <td className="text-right tabular-nums">{formatUsd(i.unitPriceCents)}</td>
                <td className="text-right tabular-nums">{formatUsd(i.lineTotalCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-base font-bold">
              <td colSpan={4} className="text-right">
                Total
              </td>
              <td className="text-right tabular-nums" data-invoice-total>
                {formatUsd(invoice.totalCents)}
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  );
}
