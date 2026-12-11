import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { DomainError } from "@/domain/errors";
import { assertPoTransition, type PoStatus } from "@/domain/po-status";
import { toBaseQty, type Uom } from "@/domain/uom";
import { docNo } from "@/lib/doc-no";
import type { Db } from "../db/client";
import { runTx } from "../db/tx";
import { products, productUoms, purchaseOrderItems, purchaseOrders, suppliers } from "../db/schema";
import { listLowStock, receiveStock } from "./inventory.service";

export type PoLineInput = {
  productId: number;
  uom: Uom;
  qty: number;
  unitCostCents?: number;
  palletCount?: number;
};

export type CreatePoInput = {
  supplierId: number;
  expectedDate?: Date;
  note?: string;
  lines: PoLineInput[];
};

async function createPoInTx(tx: Db, input: CreatePoInput) {
  if (input.lines.length === 0) throw new DomainError("Đơn nhập phải có ít nhất 1 dòng hàng.");
  const [supplier] = await tx.select().from(suppliers).where(eq(suppliers.id, input.supplierId));
  if (!supplier) throw new DomainError("Nhà cung cấp không tồn tại.");
  if (!supplier.isActive) throw new DomainError(`Nhà cung cấp ${supplier.code} đã ngừng giao dịch.`);
  const productIds = [...new Set(input.lines.map((l) => l.productId))];
  const productRows = await tx.select().from(products).where(inArray(products.id, productIds));
  const uomRows = await tx.select().from(productUoms).where(inArray(productUoms.productId, productIds));
  const items = input.lines.map((l) => {
    const product = productRows.find((p) => p.id === l.productId);
    if (!product) throw new DomainError("Sản phẩm không tồn tại.");
    const uom = uomRows.find((u) => u.productId === l.productId && u.uom === l.uom);
    if (!uom) throw new DomainError(`Sản phẩm ${product.sku} không có đơn vị ${l.uom}.`);
    toBaseQty(l.qty, uom.factorToBase); // kiểm tra số lượng nguyên dương
    return {
      productId: product.id,
      uom: l.uom,
      qtyOrdered: l.qty,
      factorSnapshot: uom.factorToBase,
      unitCostCents: l.unitCostCents ?? 0,
      palletCount: l.palletCount,
    };
  });
  const [row] = await tx
    .insert(purchaseOrders)
    .values({
      poNo: `TMP-${crypto.randomUUID()}`,
      supplierId: supplier.id,
      status: "DRAFT",
      expectedDate: input.expectedDate,
      note: input.note,
    })
    .returning({ id: purchaseOrders.id });
  const poNo = docNo("PO", row.id);
  await tx.update(purchaseOrders).set({ poNo }).where(eq(purchaseOrders.id, row.id));
  await tx.insert(purchaseOrderItems).values(items.map((i) => ({ ...i, poId: row.id })));
  return { id: row.id, poNo };
}

export async function createPurchaseOrder(db: Db, input: CreatePoInput) {
  return runTx(db, (tx) => createPoInTx(tx, input));
}

/** Khoá PO, kiểm tra state machine, đổi trạng thái có điều kiện (chống nhận 2 lần). */
async function transition(
  tx: Db,
  poId: number,
  next: PoStatus,
  stamp: Partial<typeof purchaseOrders.$inferInsert>,
) {
  const [po] = await tx.select().from(purchaseOrders).where(eq(purchaseOrders.id, poId)).for("update");
  if (!po) throw new DomainError("Đơn nhập không tồn tại.");
  assertPoTransition(po.status, next);
  const updated = await tx
    .update(purchaseOrders)
    .set({ status: next, ...stamp })
    .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.status, po.status)))
    .returning({ id: purchaseOrders.id });
  if (updated.length !== 1) throw new DomainError("Đơn nhập vừa được người khác cập nhật, vui lòng tải lại.");
  return po;
}

export async function placePurchaseOrder(db: Db, poId: number): Promise<void> {
  await runTx(db, async (tx) => {
    await transition(tx, poId, "ORDERED", { orderedAt: new Date() });
  });
}

export async function cancelPurchaseOrder(db: Db, poId: number): Promise<void> {
  await runTx(db, async (tx) => {
    await transition(tx, poId, "CANCELLED", { cancelledAt: new Date() });
  });
}

export type ReceiveLineInput = { itemId: number; qtyReceived: number };

/**
 * ORDERED -> RECEIVED, nhận 1 lần. Không truyền `received` = nhận đủ;
 * dòng không có trong `received` cũng coi như nhận đủ. Số thực nhận có thể ít hơn số đặt;
 * nhiều hơn số đặt chỉ được khi người nhận đã xác nhận `allowOverReceive` (chống gõ nhầm).
 */
export async function receivePurchaseOrder(
  db: Db,
  poId: number,
  received?: ReceiveLineInput[],
  createdBy?: string,
  opts: { allowOverReceive?: boolean } = {},
): Promise<void> {
  await runTx(db, async (tx) => {
    const po = await transition(tx, poId, "RECEIVED", { receivedAt: new Date() });
    const items = await tx
      .select()
      .from(purchaseOrderItems)
      .where(eq(purchaseOrderItems.poId, poId))
      .orderBy(asc(purchaseOrderItems.id));
    const override = new Map<number, number>();
    for (const r of received ?? []) {
      if (!items.some((i) => i.id === r.itemId)) throw new DomainError("Dòng hàng không thuộc đơn nhập này.");
      if (!Number.isInteger(r.qtyReceived) || r.qtyReceived < 0) {
        throw new DomainError("Số lượng nhận phải là số nguyên không âm.");
      }
      override.set(r.itemId, r.qtyReceived);
    }
    if (!opts.allowOverReceive) {
      const over = items.filter((i) => (override.get(i.id) ?? i.qtyOrdered) > i.qtyOrdered);
      if (over.length > 0) {
        const skus = await tx
          .select({ id: products.id, sku: products.sku })
          .from(products)
          .where(inArray(products.id, over.map((i) => i.productId)));
        const detail = over
          .map((i) => `${skus.find((p) => p.id === i.productId)?.sku}: nhận ${override.get(i.id)}, đặt ${i.qtyOrdered}`)
          .join("; ");
        throw new DomainError(`Số nhận vượt số đặt (${detail}). Kiểm tra lại, hoặc tick "Xác nhận nhận vượt" nếu đúng.`);
      }
    }
    const lines = [];
    for (const item of items) {
      const qty = override.get(item.id) ?? item.qtyOrdered;
      await tx.update(purchaseOrderItems).set({ qtyReceived: qty }).where(eq(purchaseOrderItems.id, item.id));
      if (qty > 0) lines.push({ productId: item.productId, qtyBase: qty * item.factorSnapshot });
    }
    if (lines.length === 0) {
      throw new DomainError("Không có dòng nào được nhận. Nếu hàng không về, hãy huỷ đơn nhập.");
    }
    await receiveStock(tx, lines, { poId, poNo: po.poNo, createdBy });
  });
}

/**
 * Tạo PO nháp đề xuất cho các SKU sắp hết hàng, số lượng = reorder_qty quy ra thùng (làm tròn lên).
 * Không chọn SKU thì lấy các SKU sắp hết chưa có hàng đang về, để tránh đặt trùng.
 */
export async function createSuggestedPurchaseOrder(
  db: Db,
  input: { supplierId: number; productIds?: number[] },
) {
  return runTx(db, async (tx) => {
    const low = await listLowStock(tx);
    const picked = input.productIds
      ? low.filter((r) => input.productIds!.includes(r.productId))
      : low.filter((r) => r.incoming === 0);
    const lines: PoLineInput[] = [];
    for (const r of picked) {
      const carton = r.uoms.find((u) => u.uom === "CARTON");
      if (!carton || r.reorderQty <= 0) continue;
      lines.push({ productId: r.productId, uom: "CARTON", qty: Math.ceil(r.reorderQty / carton.factorToBase) });
    }
    if (lines.length === 0) throw new DomainError("Không có sản phẩm sắp hết hàng nào cần đề xuất nhập.");
    return createPoInTx(tx, { supplierId: input.supplierId, note: "PO đề xuất từ cảnh báo tồn thấp", lines });
  });
}

export async function getPurchaseOrder(db: Db, poId: number) {
  const [po] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, poId));
  if (!po) throw new DomainError("Đơn nhập không tồn tại.");
  const items = await db
    .select({
      id: purchaseOrderItems.id,
      productId: purchaseOrderItems.productId,
      sku: products.sku,
      name: products.name,
      uom: purchaseOrderItems.uom,
      qtyOrdered: purchaseOrderItems.qtyOrdered,
      factorSnapshot: purchaseOrderItems.factorSnapshot,
      qtyReceived: purchaseOrderItems.qtyReceived,
      unitCostCents: purchaseOrderItems.unitCostCents,
      palletCount: purchaseOrderItems.palletCount,
    })
    .from(purchaseOrderItems)
    .innerJoin(products, eq(products.id, purchaseOrderItems.productId))
    .where(eq(purchaseOrderItems.poId, poId))
    .orderBy(asc(purchaseOrderItems.id));
  const [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, po.supplierId));
  return { po, items, supplier };
}

export async function listPurchaseOrders(db: Db) {
  return db
    .select({
      id: purchaseOrders.id,
      poNo: purchaseOrders.poNo,
      status: purchaseOrders.status,
      supplierName: suppliers.name,
      expectedDate: purchaseOrders.expectedDate,
      createdAt: purchaseOrders.createdAt,
      receivedAt: purchaseOrders.receivedAt,
      lineCount: sql<number>`(select count(*) from purchase_order_items i where i.po_id = ${purchaseOrders.id})`.mapWith(Number),
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .orderBy(desc(purchaseOrders.id));
}
