import { DomainError } from "./errors";

export const UOMS = ["UNIT", "PACK", "CARTON"] as const;
export type Uom = (typeof UOMS)[number];

export const UOM_LABEL: Record<Uom, string> = {
  UNIT: "lẻ",
  PACK: "lốc",
  CARTON: "thùng",
};

function assertPositiveInt(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new DomainError(`${name} phải là số nguyên dương.`);
  }
}

/** Quy đổi số lượng theo đơn vị bán/nhập về đơn vị cơ sở (UNIT). */
export function toBaseQty(qty: number, factorToBase: number): number {
  assertPositiveInt(qty, "Số lượng");
  assertPositiveInt(factorToBase, "Hệ số quy đổi");
  return qty * factorToBase;
}

export type UomFactor = { uom: Uom; factorToBase: number };
export type UomPart = { uom: Uom; qty: number };

/**
 * Tách số lượng cơ sở thành các đơn vị lớn nhất có thể để hiển thị,
 * ví dụ 125 unit với thùng 24 -> 5 thùng + 5 lẻ.
 */
export function splitBaseQty(qtyBase: number, factors: UomFactor[]): UomPart[] {
  if (!Number.isInteger(qtyBase) || qtyBase < 0) {
    throw new DomainError("Số lượng tồn phải là số nguyên không âm.");
  }
  const sorted = [...factors].sort((a, b) => b.factorToBase - a.factorToBase);
  const parts: UomPart[] = [];
  let rest = qtyBase;
  for (const f of sorted) {
    const qty = Math.floor(rest / f.factorToBase);
    if (qty > 0) parts.push({ uom: f.uom, qty });
    rest -= qty * f.factorToBase;
  }
  if (rest > 0) parts.push({ uom: "UNIT", qty: rest });
  return parts;
}

export function formatBaseQty(qtyBase: number, factors: UomFactor[]): string {
  const parts = splitBaseQty(qtyBase, factors);
  if (parts.length === 0) return "0";
  return parts.map((p) => `${p.qty} ${UOM_LABEL[p.uom]}`).join(" + ");
}
