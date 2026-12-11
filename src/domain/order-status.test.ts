import { describe, expect, it } from "vitest";
import { assertOrderTransition, canOrderTransition, ORDER_STATUSES } from "./order-status";

// T-OST-1
describe("state machine đơn bán", () => {
  const allowed = new Set([
    "DRAFT>CONFIRMED",
    "DRAFT>CANCELLED",
    "CONFIRMED>SHIPPED",
    "CONFIRMED>CANCELLED",
    "SHIPPED>COMPLETED",
  ]);

  it("chỉ cho phép đúng 5 chuyển trạng thái", () => {
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        expect(canOrderTransition(from, to), `${from}>${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
  });

  it("assert ném lỗi nghiệp vụ khi không hợp lệ", () => {
    expect(() => assertOrderTransition("SHIPPED", "CANCELLED")).toThrow(/không thể/);
    expect(() => assertOrderTransition("DRAFT", "CONFIRMED")).not.toThrow();
  });
});
