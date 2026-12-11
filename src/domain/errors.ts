/** Lỗi nghiệp vụ: message tiếng Việt, hiển thị thẳng cho người dùng. */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}

export type Shortage = {
  productId: number;
  sku: string;
  name: string;
  /** Số cần và số khả dụng, theo đơn vị cơ sở. */
  required: number;
  available: number;
};

export class InsufficientStockError extends DomainError {
  constructor(public readonly shortages: Shortage[]) {
    super(
      "Không đủ hàng: " +
        shortages.map((x) => `${x.sku} cần ${x.required}, khả dụng ${x.available}`).join("; ") +
        " (đơn vị lẻ).",
    );
    this.name = "InsufficientStockError";
  }
}
