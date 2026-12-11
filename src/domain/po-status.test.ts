import { describe, expect, it } from "vitest";
import { assertPoTransition, canPoTransition, PO_STATUSES } from "./po-status";
import { isLowStock } from "./stock";

// T-PST-1
describe("state machine đơn nhập", () => {
  const allowed = new Set(["DRAFT>ORDERED", "DRAFT>CANCELLED", "ORDERED>RECEIVED", "ORDERED>CANCELLED"]);

  it("chỉ cho phép đúng 4 chuyển trạng thái", () => {
    for (const from of PO_STATUSES) {
      for (const to of PO_STATUSES) {
        expect(canPoTransition(from, to), `${from}>${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
  });

  it("assert ném lỗi nghiệp vụ khi không hợp lệ", () => {
    expect(() => assertPoTransition("RECEIVED", "CANCELLED")).toThrow(/không thể/);
    expect(() => assertPoTransition("DRAFT", "ORDERED")).not.toThrow();
  });
});

// T-LOW-2 (phần domain)
describe("cờ tồn thấp", () => {
  it("bằng ngưỡng thì gắn cờ, lớn hơn 1 thì không", () => {
    expect(isLowStock(100, 40, 60)).toBe(true);
    expect(isLowStock(101, 40, 60)).toBe(false);
    expect(isLowStock(100, 41, 60)).toBe(true);
  });
});
