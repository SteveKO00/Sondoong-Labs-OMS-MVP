import { DomainError } from "./errors";

/** Tiền luôn là integer cents (USD). */
export function lineTotalCents(qty: number, unitPriceCents: number): number {
  return qty * unitPriceCents;
}

export function sumCents(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function formatUsd(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

/** "24.5" hoặc "$1,284.70" -> cents, xử lý bằng chuỗi để không sai số thực. */
export function parseUsdToCents(input: string): number {
  const cleaned = input.trim().replace(/^\$/, "").replace(/,/g, "");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) throw new DomainError(`Số tiền không hợp lệ: "${input.trim()}".`);
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

export function centsToInput(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}
