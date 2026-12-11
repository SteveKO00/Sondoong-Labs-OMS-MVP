import { DomainError } from "./errors";

export const PO_STATUSES = ["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"] as const;
export type PoStatus = (typeof PO_STATUSES)[number];

export const PO_STATUS_LABEL: Record<PoStatus, string> = {
  DRAFT: "Nháp",
  ORDERED: "Đã đặt hàng",
  RECEIVED: "Đã nhận hàng",
  CANCELLED: "Đã huỷ",
};

const TRANSITIONS: Record<PoStatus, readonly PoStatus[]> = {
  DRAFT: ["ORDERED", "CANCELLED"],
  ORDERED: ["RECEIVED", "CANCELLED"],
  RECEIVED: [],
  CANCELLED: [],
};

export function canPoTransition(from: PoStatus, to: PoStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertPoTransition(from: PoStatus, to: PoStatus): void {
  if (!canPoTransition(from, to)) {
    throw new DomainError(
      `Đơn nhập đang ở trạng thái "${PO_STATUS_LABEL[from]}", không thể chuyển sang "${PO_STATUS_LABEL[to]}".`,
    );
  }
}
