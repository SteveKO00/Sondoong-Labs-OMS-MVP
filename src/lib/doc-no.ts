/** Số chứng từ sinh từ id: SO-000008, INV-000007, PO-000004. */
export function docNo(prefix: "SO" | "INV" | "PO", id: number): string {
  return `${prefix}-${String(id).padStart(6, "0")}`;
}
