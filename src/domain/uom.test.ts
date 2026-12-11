import { describe, expect, it } from "vitest";
import { formatBaseQty, splitBaseQty, toBaseQty, type UomFactor } from "./uom";

const factors: UomFactor[] = [
  { uom: "UNIT", factorToBase: 1 },
  { uom: "PACK", factorToBase: 6 },
  { uom: "CARTON", factorToBase: 24 },
];

describe("uom", () => {
  it("quy đổi về đơn vị cơ sở", () => {
    expect(toBaseQty(3, 24)).toBe(72);
    expect(toBaseQty(4, 6)).toBe(24);
    expect(toBaseQty(5, 1)).toBe(5);
  });

  it("từ chối số lượng không hợp lệ", () => {
    expect(() => toBaseQty(0, 24)).toThrow();
    expect(() => toBaseQty(-1, 24)).toThrow();
    expect(() => toBaseQty(1.5, 24)).toThrow();
    expect(() => toBaseQty(1, 0)).toThrow();
  });

  it("tách tồn kho thành thùng + lốc + lẻ", () => {
    expect(splitBaseQty(125, factors)).toEqual([
      { uom: "CARTON", qty: 5 },
      { uom: "UNIT", qty: 5 },
    ]);
    expect(splitBaseQty(35, factors)).toEqual([
      { uom: "CARTON", qty: 1 },
      { uom: "PACK", qty: 1 },
      { uom: "UNIT", qty: 5 },
    ]);
    expect(splitBaseQty(0, factors)).toEqual([]);
  });

  it("tách rồi quy đổi lại ra đúng số ban đầu", () => {
    for (const n of [0, 1, 5, 6, 23, 24, 25, 143, 960]) {
      const total = splitBaseQty(n, factors).reduce(
        (sum, p) => sum + p.qty * factors.find((f) => f.uom === p.uom)!.factorToBase,
        0,
      );
      expect(total).toBe(n);
    }
  });

  it("hiển thị tiếng Việt", () => {
    expect(formatBaseQty(125, factors)).toBe("5 thùng + 5 lẻ");
    expect(formatBaseQty(0, factors)).toBe("0");
  });
});
