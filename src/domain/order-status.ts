import { DomainError } from "./errors";

export const ORDER_STATUSES = ["DRAFT", "CONFIRMED", "SHIPPED", "COMPLETED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  DRAFT: "Nháp",
  CONFIRMED: "Đã xác nhận",
  SHIPPED: "Đã xuất kho",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã huỷ",
};

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  DRAFT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canOrderTransition(from, to)) {
    throw new DomainError(
      `Đơn đang ở trạng thái "${ORDER_STATUS_LABEL[from]}", không thể chuyển sang "${ORDER_STATUS_LABEL[to]}".`,
    );
  }
}
