import { asc, desc, eq } from "drizzle-orm";
import { DomainError } from "@/domain/errors";
import { docNo } from "@/lib/doc-no";
import type { Db } from "../db/client";
import { customers, invoices, salesOrderItems, salesOrders } from "../db/schema";

// Invoice chỉ đổi trạng thái theo đơn bán; các hàm này được order.service gọi trong transaction của nó.

export async function issueInvoice(tx: Db, orderId: number, totalCents: number, issuedAt: Date) {
  const [row] = await tx
    .insert(invoices)
    .values({ invoiceNo: `TMP-${orderId}`, orderId, totalCents, status: "ISSUED", issuedAt })
    .returning({ id: invoices.id });
  await tx.update(invoices).set({ invoiceNo: docNo("INV", row.id) }).where(eq(invoices.id, row.id));
}

export async function voidInvoice(tx: Db, orderId: number) {
  await tx.update(invoices).set({ status: "VOID" }).where(eq(invoices.orderId, orderId));
}

export async function markInvoicePaid(tx: Db, orderId: number, paidAt: Date) {
  await tx.update(invoices).set({ status: "PAID", paidAt }).where(eq(invoices.orderId, orderId));
}

export async function listInvoices(db: Db) {
  return db
    .select({
      id: invoices.id,
      invoiceNo: invoices.invoiceNo,
      status: invoices.status,
      totalCents: invoices.totalCents,
      issuedAt: invoices.issuedAt,
      paidAt: invoices.paidAt,
      orderId: salesOrders.id,
      orderNo: salesOrders.orderNo,
      channel: salesOrders.channel,
      customerName: customers.name,
    })
    .from(invoices)
    .innerJoin(salesOrders, eq(salesOrders.id, invoices.orderId))
    .innerJoin(customers, eq(customers.id, salesOrders.customerId))
    .orderBy(desc(invoices.id));
}

export async function getInvoice(db: Db, invoiceId: number) {
  const [row] = await db
    .select({ invoice: invoices, order: salesOrders, customer: customers })
    .from(invoices)
    .innerJoin(salesOrders, eq(salesOrders.id, invoices.orderId))
    .innerJoin(customers, eq(customers.id, salesOrders.customerId))
    .where(eq(invoices.id, invoiceId));
  if (!row) throw new DomainError("Hoá đơn không tồn tại.");
  const items = await db
    .select()
    .from(salesOrderItems)
    .where(eq(salesOrderItems.orderId, row.order.id))
    .orderBy(asc(salesOrderItems.id));
  return { ...row, items };
}
