import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { DomainError, InsufficientStockError, type Shortage } from "@/domain/errors";
import { availableQty, isLowStock } from "@/domain/stock";
import type { UomFactor } from "@/domain/uom";
import type { Db } from "../db/client";
import { runTx } from "../db/tx";
import {
  products,
  productUoms,
  purchaseOrderItems,
  purchaseOrders,
  stockLevels,
  stockMovements,
} from "../db/schema";

// NƠI DUY NHẤT được ghi stock_levels & stock_movements.
// Các hàm ghi nhận `tx` của transaction do service gọi nó mở.

export type StockLine = { productId: number; qtyBase: number };

function sumByProduct(lines: StockLine[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const l of lines) map.set(l.productId, (map.get(l.productId) ?? 0) + l.qtyBase);
  return map;
}

/** Khoá các dòng tồn kho theo thứ tự product_id tăng dần (tránh deadlock). */
async function lockStock(tx: Db, productIds: number[]) {
  const rows = await tx
    .select({
      productId: stockLevels.productId,
      onHand: stockLevels.onHand,
      reserved: stockLevels.reserved,
      sku: products.sku,
      name: products.name,
    })
    .from(stockLevels)
    .innerJoin(products, eq(products.id, stockLevels.productId))
    .where(inArray(stockLevels.productId, productIds))
    .orderBy(asc(stockLevels.productId))
    .for("update", { of: stockLevels });
  return new Map(rows.map((r) => [r.productId, r]));
}

/** Tạo dòng tồn kho 0 cho sản phẩm mới. */
export async function initStockLevel(tx: Db, productId: number): Promise<void> {
  await tx.insert(stockLevels).values({ productId, onHand: 0, reserved: 0 });
}

/** Giữ hàng cho đơn. Thiếu bất kỳ SKU nào thì ném lỗi và không giữ gì. */
export async function reserveStock(tx: Db, lines: StockLine[]): Promise<void> {
  const need = sumByProduct(lines);
  const locked = await lockStock(tx, [...need.keys()]);
  const shortages: Shortage[] = [];
  for (const [productId, required] of need) {
    const st = locked.get(productId)!;
    const available = availableQty(st.onHand, st.reserved);
    if (required > available) {
      shortages.push({ productId, sku: st.sku, name: st.name, required, available });
    }
  }
  if (shortages.length > 0) throw new InsufficientStockError(shortages);
  for (const [productId, required] of need) {
    const st = locked.get(productId)!;
    await tx
      .update(stockLevels)
      .set({ reserved: st.reserved + required, updatedAt: new Date() })
      .where(eq(stockLevels.productId, productId));
  }
}

/** Nhả hàng đã giữ (huỷ đơn CONFIRMED). */
export async function releaseReservation(tx: Db, lines: StockLine[]): Promise<void> {
  const need = sumByProduct(lines);
  const locked = await lockStock(tx, [...need.keys()]);
  for (const [productId, qty] of need) {
    const st = locked.get(productId)!;
    await tx
      .update(stockLevels)
      .set({ reserved: st.reserved - qty, updatedAt: new Date() })
      .where(eq(stockLevels.productId, productId));
  }
}

/** Xuất kho hàng đã giữ: trừ on_hand và reserved, ghi 1 dòng SALE_OUT cho mỗi dòng hàng. */
export async function shipReservedStock(
  tx: Db,
  lines: StockLine[],
  ref: { orderId: number; orderNo: string; createdBy?: string },
): Promise<void> {
  const locked = await lockStock(tx, [...sumByProduct(lines).keys()]);
  const balance = new Map([...locked].map(([id, st]) => [id, st.onHand]));
  const now = new Date();
  const movements: (typeof stockMovements.$inferInsert)[] = [];
  for (const l of lines) {
    const next = balance.get(l.productId)! - l.qtyBase;
    balance.set(l.productId, next);
    movements.push({
      productId: l.productId,
      type: "SALE_OUT",
      qtyDelta: -l.qtyBase,
      balanceAfter: next,
      refType: "SALES_ORDER",
      refId: ref.orderId,
      note: `Xuất kho ${ref.orderNo}`,
      createdBy: ref.createdBy,
      createdAt: now,
    });
  }
  for (const [productId, qty] of sumByProduct(lines)) {
    const st = locked.get(productId)!;
    await tx
      .update(stockLevels)
      .set({ onHand: st.onHand - qty, reserved: st.reserved - qty, updatedAt: now })
      .where(eq(stockLevels.productId, productId));
  }
  await tx.insert(stockMovements).values(movements);
}

/** Nhập kho theo đơn nhập: cộng on_hand, ghi 1 dòng RECEIPT_IN cho mỗi dòng hàng. */
export async function receiveStock(
  tx: Db,
  lines: StockLine[],
  ref: { poId: number; poNo: string; createdBy?: string },
): Promise<void> {
  const locked = await lockStock(tx, [...sumByProduct(lines).keys()]);
  const balance = new Map([...locked].map(([id, st]) => [id, st.onHand]));
  const now = new Date();
  const movements: (typeof stockMovements.$inferInsert)[] = [];
  for (const l of lines) {
    const next = balance.get(l.productId)! + l.qtyBase;
    balance.set(l.productId, next);
    movements.push({
      productId: l.productId,
      type: "RECEIPT_IN",
      qtyDelta: l.qtyBase,
      balanceAfter: next,
      refType: "PURCHASE_ORDER",
      refId: ref.poId,
      note: `Nhập kho ${ref.poNo}`,
      createdBy: ref.createdBy,
      createdAt: now,
    });
  }
  for (const [productId, next] of balance) {
    await tx.update(stockLevels).set({ onHand: next, updatedAt: now }).where(eq(stockLevels.productId, productId));
  }
  await tx.insert(stockMovements).values(movements);
}

export type AdjustStockInput = {
  productId: number;
  type: "ADJUSTMENT" | "DAMAGE_OUT";
  /** Theo đơn vị cơ sở, có dấu. Hàng huỷ luôn âm. */
  qtyDelta: number;
  note: string;
  createdBy?: string;
};

/** Điều chỉnh kiểm kê hoặc ghi hàng huỷ. Không được làm on_hand thấp hơn số đang giữ. */
export async function adjustStock(db: Db, input: AdjustStockInput): Promise<void> {
  if (!Number.isInteger(input.qtyDelta) || input.qtyDelta === 0) {
    throw new DomainError("Số lượng điều chỉnh phải là số nguyên khác 0.");
  }
  if (input.type === "DAMAGE_OUT" && input.qtyDelta > 0) {
    throw new DomainError("Hàng huỷ phải là số lượng giảm.");
  }
  const note = input.note.trim();
  if (!note) throw new DomainError("Phải ghi lý do điều chỉnh.");
  await runTx(db, async (tx) => {
    const st = (await lockStock(tx, [input.productId])).get(input.productId);
    if (!st) throw new DomainError("Sản phẩm không tồn tại.");
    const next = st.onHand + input.qtyDelta;
    if (next < st.reserved) {
      throw new DomainError(
        `Không thể giảm ${st.sku} xuống ${next}: đang giữ ${st.reserved} cho đơn đã xác nhận (tồn thực ${st.onHand}).`,
      );
    }
    const now = new Date();
    await tx.update(stockLevels).set({ onHand: next, updatedAt: now }).where(eq(stockLevels.productId, input.productId));
    await tx.insert(stockMovements).values({
      productId: input.productId,
      type: input.type,
      qtyDelta: input.qtyDelta,
      balanceAfter: next,
      refType: "MANUAL",
      note,
      createdBy: input.createdBy,
      createdAt: now,
    });
  });
}

export type StockRow = {
  productId: number;
  sku: string;
  name: string;
  specText: string | null;
  onHand: number;
  reserved: number;
  available: number;
  reorderLevel: number;
  reorderQty: number;
  /** Hàng đang về: tổng các đơn nhập ORDERED chưa nhận, theo đơn vị cơ sở. */
  incoming: number;
  isLow: boolean;
  uoms: UomFactor[];
};

export async function listStock(db: Db): Promise<StockRow[]> {
  const rows = await db
    .select({
      productId: products.id,
      sku: products.sku,
      name: products.name,
      specText: products.specText,
      reorderLevel: products.reorderLevel,
      reorderQty: products.reorderQty,
      onHand: stockLevels.onHand,
      reserved: stockLevels.reserved,
    })
    .from(products)
    .innerJoin(stockLevels, eq(stockLevels.productId, products.id))
    .where(eq(products.isActive, true))
    .orderBy(asc(products.sku));
  const uoms = await db
    .select({
      productId: productUoms.productId,
      uom: productUoms.uom,
      factorToBase: productUoms.factorToBase,
    })
    .from(productUoms);
  const incomingRows = await db
    .select({
      productId: purchaseOrderItems.productId,
      qty: sql<number>`sum(${purchaseOrderItems.qtyOrdered} * ${purchaseOrderItems.factorSnapshot})`.mapWith(Number),
    })
    .from(purchaseOrderItems)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, purchaseOrderItems.poId))
    .where(eq(purchaseOrders.status, "ORDERED"))
    .groupBy(purchaseOrderItems.productId);
  const incoming = new Map(incomingRows.map((r) => [r.productId, r.qty]));
  return rows.map((r) => ({
    ...r,
    incoming: incoming.get(r.productId) ?? 0,
    available: availableQty(r.onHand, r.reserved),
    isLow: isLowStock(r.onHand, r.reserved, r.reorderLevel),
    uoms: uoms.filter((u) => u.productId === r.productId),
  }));
}

/** Các SKU sắp hết hàng: available <= reorder_level. */
export async function listLowStock(db: Db): Promise<StockRow[]> {
  return (await listStock(db)).filter((r) => r.isLow);
}

export async function listMovements(db: Db, opts: { productId?: number; limit?: number } = {}) {
  const q = db
    .select({
      id: stockMovements.id,
      productId: stockMovements.productId,
      sku: products.sku,
      name: products.name,
      type: stockMovements.type,
      qtyDelta: stockMovements.qtyDelta,
      balanceAfter: stockMovements.balanceAfter,
      refType: stockMovements.refType,
      refId: stockMovements.refId,
      note: stockMovements.note,
      createdBy: stockMovements.createdBy,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .where(opts.productId ? eq(stockMovements.productId, opts.productId) : undefined)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(opts.limit ?? 500);
  return q;
}

function csvCell(v: string | number | null | undefined): string {
  const t = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/**
 * Sổ kho dạng CSV (mở được bằng Excel), cũ trước mới sau, để thủ kho đối chiếu với file Excel đang dùng.
 * `from` / `to` là ngày (UTC), tính trọn ngày `to`.
 */
export async function exportMovementsCsv(db: Db, opts: { from?: Date; to?: Date } = {}): Promise<string> {
  const conds = [];
  if (opts.from) conds.push(gte(stockMovements.createdAt, opts.from));
  if (opts.to) conds.push(lt(stockMovements.createdAt, new Date(opts.to.getTime() + 86_400_000)));
  const rows = await db
    .select({
      createdAt: stockMovements.createdAt,
      sku: products.sku,
      name: products.name,
      type: stockMovements.type,
      qtyDelta: stockMovements.qtyDelta,
      balanceAfter: stockMovements.balanceAfter,
      refType: stockMovements.refType,
      refId: stockMovements.refId,
      note: stockMovements.note,
      createdBy: stockMovements.createdBy,
    })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(stockMovements.createdAt), asc(stockMovements.id));
  const header = ["date", "sku", "name", "type", "qty_delta", "balance_after", "ref", "note", "created_by"];
  const lines = rows.map((r) =>
    [
      r.createdAt.toISOString(),
      r.sku,
      r.name,
      r.type,
      r.qtyDelta,
      r.balanceAfter,
      r.refId ? `${r.refType}#${r.refId}` : r.refType,
      r.note,
      r.createdBy,
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n") + "\n";
}
