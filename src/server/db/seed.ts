import { lineTotalCents, sumCents } from "@/domain/money";
import { toBaseQty, type Uom } from "@/domain/uom";
import type { Db } from "./client";
import * as s from "./schema";
import {
  day,
  SEED_CUSTOMERS,
  SEED_MANUAL_MOVEMENTS,
  SEED_ORDERS,
  SEED_POS,
  SEED_PRODUCTS,
  SEED_SUPPLIERS,
} from "./seed-data";

type Movement = typeof s.stockMovements.$inferInsert & { createdAt: Date };

const SEED_USER = "seed";

/**
 * Seed dữ liệu demo vào DB rỗng. Đây là ngoại lệ duy nhất được ghi thẳng
 * stock_levels / stock_movements ngoài inventory.service (xem CLAUDE.md mục 5).
 */
export async function seedDatabase(db: Db): Promise<void> {
  // --- Danh mục ---
  const productRows = await db
    .insert(s.products)
    .values(
      SEED_PRODUCTS.map((p) => ({
        sku: p.sku,
        name: p.name,
        nameVi: p.nameVi,
        brand: p.brand,
        specText: p.specText,
        reorderLevel: p.reorderLevel,
        reorderQty: p.reorderQty,
        createdAt: day(0),
      })),
    )
    .returning({ id: s.products.id, sku: s.products.sku, name: s.products.name });
  const productBySku = new Map(productRows.map((r) => [r.sku, r]));

  const uomMap = new Map<string, { factor: number; priceCents: number }>();
  const uomRows: (typeof s.productUoms.$inferInsert)[] = [];
  for (const p of SEED_PRODUCTS) {
    const productId = productBySku.get(p.sku)!.id;
    const unitPrice = p.unitPriceCents ?? Math.ceil((p.cartonPriceCents * 13) / (p.unitsPerCarton * 10));
    const entries: [Uom, number, number][] = [
      ["UNIT", 1, unitPrice],
      ["CARTON", p.unitsPerCarton, p.cartonPriceCents],
    ];
    if (p.unitsPerPack) {
      const packPrice = Math.ceil((p.cartonPriceCents * p.unitsPerPack * 11) / (p.unitsPerCarton * 10));
      entries.push(["PACK", p.unitsPerPack, packPrice]);
    }
    for (const [uom, factor, priceCents] of entries) {
      uomRows.push({ productId, uom, factorToBase: factor, priceCents });
      uomMap.set(`${p.sku}:${uom}`, { factor, priceCents });
    }
  }
  await db.insert(s.productUoms).values(uomRows);

  const customerRows = await db
    .insert(s.customers)
    .values(SEED_CUSTOMERS.map((c) => ({ ...c, createdAt: day(0) })))
    .returning({ id: s.customers.id, code: s.customers.code, address: s.customers.address });
  const customerByCode = new Map(customerRows.map((r) => [r.code, r]));

  const supplierRows = await db
    .insert(s.suppliers)
    .values(SEED_SUPPLIERS.map((x) => ({ ...x, createdAt: day(0) })))
    .returning({ id: s.suppliers.id, code: s.suppliers.code });
  const supplierByCode = new Map(supplierRows.map((r) => [r.code, r.id]));

  // --- Chứng từ ---
  const movements: Movement[] = [];
  const reserved = new Map<number, number>();

  for (const p of SEED_PRODUCTS) {
    movements.push({
      productId: productBySku.get(p.sku)!.id,
      type: "OPENING",
      qtyDelta: p.openingCartons * p.unitsPerCarton,
      balanceAfter: 0,
      refType: "MANUAL",
      note: "Tồn đầu kỳ",
      createdBy: SEED_USER,
      createdAt: day(0),
    });
  }

  for (const po of SEED_POS) {
    const [row] = await db
      .insert(s.purchaseOrders)
      .values({
        poNo: po.poNo,
        supplierId: supplierByCode.get(po.supplierCode)!,
        status: po.status,
        expectedDate: po.expectedDate,
        note: po.note,
        createdAt: po.createdAt,
        orderedAt: po.orderedAt,
        receivedAt: po.receivedAt,
      })
      .returning({ id: s.purchaseOrders.id });
    await db.insert(s.purchaseOrderItems).values(
      po.lines.map((l) => ({
        poId: row.id,
        productId: productBySku.get(l.sku)!.id,
        uom: l.uom,
        qtyOrdered: l.qty,
        factorSnapshot: uomMap.get(`${l.sku}:${l.uom}`)!.factor,
        qtyReceived: po.status === "RECEIVED" ? (l.qtyReceived ?? l.qty) : null,
        unitCostCents: l.unitCostCents,
        palletCount: l.palletCount,
      })),
    );
    if (po.status === "RECEIVED") {
      for (const l of po.lines) {
        const received = l.qtyReceived ?? l.qty;
        if (received === 0) continue;
        movements.push({
          productId: productBySku.get(l.sku)!.id,
          type: "RECEIPT_IN",
          qtyDelta: toBaseQty(received, uomMap.get(`${l.sku}:${l.uom}`)!.factor),
          balanceAfter: 0,
          refType: "PURCHASE_ORDER",
          refId: row.id,
          note: `Nhập kho ${po.poNo}`,
          createdBy: SEED_USER,
          createdAt: po.receivedAt!,
        });
      }
    }
  }

  let invoiceSeq = 0;
  for (const o of SEED_ORDERS) {
    const customer = customerByCode.get(o.customerCode)!;
    const items = o.lines.map((l) => {
      const product = productBySku.get(l.sku)!;
      const u = uomMap.get(`${l.sku}:${l.uom}`)!;
      return {
        productId: product.id,
        skuSnapshot: product.sku,
        nameSnapshot: product.name,
        uom: l.uom,
        qty: l.qty,
        factorSnapshot: u.factor,
        qtyBase: toBaseQty(l.qty, u.factor),
        unitPriceCents: u.priceCents,
        lineTotalCents: lineTotalCents(l.qty, u.priceCents),
      };
    });
    const totalCents = sumCents(items.map((i) => i.lineTotalCents));
    const [row] = await db
      .insert(s.salesOrders)
      .values({
        orderNo: o.orderNo,
        channel: o.channel,
        platform: o.platform,
        externalOrderId: o.externalOrderId,
        customerId: customer.id,
        status: o.status,
        shipTo: customer.address,
        billTo: customer.address,
        totalCents,
        note: o.note,
        createdAt: o.createdAt,
        confirmedAt: o.confirmedAt,
        shippedAt: o.shippedAt,
        completedAt: o.completedAt,
        cancelledAt: o.cancelledAt,
      })
      .returning({ id: s.salesOrders.id });
    await db.insert(s.salesOrderItems).values(items.map((i) => ({ ...i, orderId: row.id })));

    // Đơn nào từng được xác nhận thì có invoice.
    if (o.confirmedAt) {
      invoiceSeq += 1;
      await db.insert(s.invoices).values({
        invoiceNo: `INV-${String(invoiceSeq).padStart(6, "0")}`,
        orderId: row.id,
        status: o.status === "CANCELLED" ? "VOID" : o.status === "COMPLETED" ? "PAID" : "ISSUED",
        totalCents,
        issuedAt: o.confirmedAt,
        paidAt: o.completedAt,
      });
    }
    if (o.status === "CONFIRMED") {
      for (const i of items) {
        reserved.set(i.productId, (reserved.get(i.productId) ?? 0) + i.qtyBase);
      }
    }
    if (o.status === "SHIPPED" || o.status === "COMPLETED") {
      for (const i of items) {
        movements.push({
          productId: i.productId,
          type: "SALE_OUT",
          qtyDelta: -i.qtyBase,
          balanceAfter: 0,
          refType: "SALES_ORDER",
          refId: row.id,
          note: `Xuất kho ${o.orderNo}`,
          createdBy: SEED_USER,
          createdAt: o.shippedAt!,
        });
      }
    }
  }

  for (const m of SEED_MANUAL_MOVEMENTS) {
    movements.push({
      productId: productBySku.get(m.sku)!.id,
      type: m.type,
      qtyDelta: m.qtyDelta,
      balanceAfter: 0,
      refType: "MANUAL",
      note: m.note,
      createdBy: SEED_USER,
      createdAt: m.at,
    });
  }

  // --- Ledger theo thứ tự thời gian, tính số dư luỹ kế ---
  movements.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const onHand = new Map<number, number>();
  for (const m of movements) {
    const balance = (onHand.get(m.productId) ?? 0) + m.qtyDelta;
    onHand.set(m.productId, balance);
    m.balanceAfter = balance;
  }
  await db.insert(s.stockMovements).values(movements);
  await db.insert(s.stockLevels).values(
    productRows.map((p) => ({
      productId: p.id,
      onHand: onHand.get(p.id) ?? 0,
      reserved: reserved.get(p.id) ?? 0,
      updatedAt: day(8),
    })),
  );
}
