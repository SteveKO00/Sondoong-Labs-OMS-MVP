import { asc, eq } from "drizzle-orm";
import { DomainError } from "@/domain/errors";
import type { Uom } from "@/domain/uom";
import type { Db } from "../db/client";
import { runTx } from "../db/tx";
import { customers, products, productUoms, suppliers } from "../db/schema";
import { initStockLevel } from "./inventory.service";

const UOM_ORDER: Record<Uom, number> = { UNIT: 0, PACK: 1, CARTON: 2 };

export async function listProducts(db: Db, opts: { includeInactive?: boolean } = {}) {
  const rows = await db
    .select()
    .from(products)
    .where(opts.includeInactive ? undefined : eq(products.isActive, true))
    .orderBy(asc(products.sku));
  const uoms = await db.select().from(productUoms);
  return rows.map((p) => ({
    ...p,
    uoms: uoms
      .filter((u) => u.productId === p.id)
      .sort((a, b) => UOM_ORDER[a.uom] - UOM_ORDER[b.uom])
      .map((u) => ({ uom: u.uom, factorToBase: u.factorToBase, priceCents: u.priceCents })),
  }));
}

export type ProductWithUoms = Awaited<ReturnType<typeof listProducts>>[number];

export async function getProduct(db: Db, productId: number): Promise<ProductWithUoms> {
  const row = (await listProducts(db, { includeInactive: true })).find((p) => p.id === productId);
  if (!row) throw new DomainError("Sản phẩm không tồn tại.");
  return row;
}

export async function listCustomers(db: Db, type?: "WHOLESALE" | "MARKETPLACE_BUYER") {
  return db
    .select()
    .from(customers)
    .where(type ? eq(customers.type, type) : undefined)
    .orderBy(asc(customers.code));
}

export async function listSuppliers(db: Db) {
  return db.select().from(suppliers).where(eq(suppliers.isActive, true)).orderBy(asc(suppliers.code));
}

function assertNonNegInt(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0) throw new DomainError(`${label} phải là số nguyên không âm.`);
}

export type CreateProductInput = {
  sku: string;
  name: string;
  nameVi?: string;
  brand?: string;
  specText?: string;
  unitsPerCarton: number;
  unitsPerPack?: number;
  unitPriceCents: number;
  packPriceCents?: number;
  cartonPriceCents: number;
  reorderLevel: number;
  reorderQty: number;
};

/** Tạo sản phẩm với quy cách đóng gói cố định và tồn kho 0 (nhập tồn đầu bằng điều chỉnh hoặc đơn nhập). */
export async function createProduct(db: Db, input: CreateProductInput) {
  const sku = input.sku.trim().toUpperCase();
  const name = input.name.trim();
  if (!sku) throw new DomainError("Phải nhập mã SKU.");
  if (!name) throw new DomainError("Phải nhập tên sản phẩm.");
  if (!Number.isInteger(input.unitsPerCarton) || input.unitsPerCarton <= 0) {
    throw new DomainError("Số đơn vị lẻ mỗi thùng phải là số nguyên dương.");
  }
  if (input.unitsPerPack !== undefined) {
    if (!Number.isInteger(input.unitsPerPack) || input.unitsPerPack <= 1 || input.unitsPerPack >= input.unitsPerCarton) {
      throw new DomainError("Số đơn vị lẻ mỗi lốc phải lớn hơn 1 và nhỏ hơn số mỗi thùng.");
    }
    if (input.unitsPerCarton % input.unitsPerPack !== 0) {
      throw new DomainError("Số đơn vị mỗi thùng phải chia hết cho số đơn vị mỗi lốc.");
    }
    if (input.packPriceCents === undefined) throw new DomainError("Phải nhập giá lốc.");
    assertNonNegInt(input.packPriceCents, "Giá lốc");
  }
  assertNonNegInt(input.unitPriceCents, "Giá lẻ");
  assertNonNegInt(input.cartonPriceCents, "Giá thùng");
  assertNonNegInt(input.reorderLevel, "Ngưỡng cảnh báo");
  assertNonNegInt(input.reorderQty, "Số lượng nhập gợi ý");

  return runTx(db, async (tx) => {
    const dup = await tx.select({ id: products.id }).from(products).where(eq(products.sku, sku));
    if (dup.length > 0) throw new DomainError(`Mã SKU ${sku} đã tồn tại.`);
    const [row] = await tx
      .insert(products)
      .values({
        sku,
        name,
        nameVi: input.nameVi?.trim() || null,
        brand: input.brand?.trim() || null,
        specText: input.specText?.trim() || null,
        reorderLevel: input.reorderLevel,
        reorderQty: input.reorderQty,
      })
      .returning({ id: products.id });
    const uoms: (typeof productUoms.$inferInsert)[] = [
      { productId: row.id, uom: "UNIT", factorToBase: 1, priceCents: input.unitPriceCents },
      { productId: row.id, uom: "CARTON", factorToBase: input.unitsPerCarton, priceCents: input.cartonPriceCents },
    ];
    if (input.unitsPerPack !== undefined) {
      uoms.push({ productId: row.id, uom: "PACK", factorToBase: input.unitsPerPack, priceCents: input.packPriceCents! });
    }
    await tx.insert(productUoms).values(uoms);
    await initStockLevel(tx, row.id);
    return { id: row.id, sku };
  });
}

export type UpdateProductInput = {
  name?: string;
  nameVi?: string;
  brand?: string;
  specText?: string;
  reorderLevel?: number;
  reorderQty?: number;
  isActive?: boolean;
  /** Chỉ đổi giá; hệ số quy đổi không sửa được sau khi tạo. */
  prices?: Partial<Record<Uom, number>>;
};

export async function updateProduct(db: Db, productId: number, input: UpdateProductInput): Promise<void> {
  if (input.name !== undefined && !input.name.trim()) throw new DomainError("Phải nhập tên sản phẩm.");
  if (input.reorderLevel !== undefined) assertNonNegInt(input.reorderLevel, "Ngưỡng cảnh báo");
  if (input.reorderQty !== undefined) assertNonNegInt(input.reorderQty, "Số lượng nhập gợi ý");
  for (const price of Object.values(input.prices ?? {})) assertNonNegInt(price, "Giá");

  await runTx(db, async (tx) => {
    const [product] = await tx.select().from(products).where(eq(products.id, productId)).for("update");
    if (!product) throw new DomainError("Sản phẩm không tồn tại.");
    await tx
      .update(products)
      .set({
        name: input.name?.trim() ?? product.name,
        nameVi: input.nameVi !== undefined ? input.nameVi.trim() || null : product.nameVi,
        brand: input.brand !== undefined ? input.brand.trim() || null : product.brand,
        specText: input.specText !== undefined ? input.specText.trim() || null : product.specText,
        reorderLevel: input.reorderLevel ?? product.reorderLevel,
        reorderQty: input.reorderQty ?? product.reorderQty,
        isActive: input.isActive ?? product.isActive,
      })
      .where(eq(products.id, productId));
    const existing = await tx.select().from(productUoms).where(eq(productUoms.productId, productId));
    for (const [uom, priceCents] of Object.entries(input.prices ?? {})) {
      const row = existing.find((u) => u.uom === uom);
      if (!row) throw new DomainError(`Sản phẩm ${product.sku} không có đơn vị ${uom}.`);
      await tx.update(productUoms).set({ priceCents }).where(eq(productUoms.id, row.id));
    }
  });
}

export type CustomerInput = { code: string; name: string; phone?: string; address?: string };

/** Khách sỉ mới (khách sàn được tạo tự động khi nhập đơn sàn). */
export async function createCustomer(db: Db, input: CustomerInput) {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code) throw new DomainError("Phải nhập mã khách hàng.");
  if (!name) throw new DomainError("Phải nhập tên khách hàng.");
  return runTx(db, async (tx) => {
    const dup = await tx.select({ id: customers.id }).from(customers).where(eq(customers.code, code));
    if (dup.length > 0) throw new DomainError(`Mã khách hàng ${code} đã tồn tại.`);
    const [row] = await tx
      .insert(customers)
      .values({ code, name, type: "WHOLESALE", phone: input.phone?.trim() || null, address: input.address?.trim() || null })
      .returning({ id: customers.id });
    return { id: row.id, code };
  });
}

export async function updateCustomer(
  db: Db,
  customerId: number,
  input: { name: string; phone?: string; address?: string; isActive: boolean },
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new DomainError("Phải nhập tên khách hàng.");
  const updated = await db
    .update(customers)
    .set({ name, phone: input.phone?.trim() || null, address: input.address?.trim() || null, isActive: input.isActive })
    .where(eq(customers.id, customerId))
    .returning({ id: customers.id });
  if (updated.length !== 1) throw new DomainError("Khách hàng không tồn tại.");
}

export async function getCustomer(db: Db, customerId: number) {
  const [row] = await db.select().from(customers).where(eq(customers.id, customerId));
  if (!row) throw new DomainError("Khách hàng không tồn tại.");
  return row;
}

export type SupplierInput = { code: string; name: string; contact?: string };

export async function createSupplier(db: Db, input: SupplierInput) {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code) throw new DomainError("Phải nhập mã nhà cung cấp.");
  if (!name) throw new DomainError("Phải nhập tên nhà cung cấp.");
  return runTx(db, async (tx) => {
    const dup = await tx.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.code, code));
    if (dup.length > 0) throw new DomainError(`Mã nhà cung cấp ${code} đã tồn tại.`);
    const [row] = await tx
      .insert(suppliers)
      .values({ code, name, contact: input.contact?.trim() || null })
      .returning({ id: suppliers.id });
    return { id: row.id, code };
  });
}

export async function updateSupplier(
  db: Db,
  supplierId: number,
  input: { name: string; contact?: string; isActive: boolean },
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new DomainError("Phải nhập tên nhà cung cấp.");
  const updated = await db
    .update(suppliers)
    .set({ name, contact: input.contact?.trim() || null, isActive: input.isActive })
    .where(eq(suppliers.id, supplierId))
    .returning({ id: suppliers.id });
  if (updated.length !== 1) throw new DomainError("Nhà cung cấp không tồn tại.");
}

export async function getSupplier(db: Db, supplierId: number) {
  const [row] = await db.select().from(suppliers).where(eq(suppliers.id, supplierId));
  if (!row) throw new DomainError("Nhà cung cấp không tồn tại.");
  return row;
}

export async function listAllSuppliers(db: Db) {
  return db.select().from(suppliers).orderBy(asc(suppliers.code));
}
