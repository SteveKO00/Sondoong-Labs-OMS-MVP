"use client";

import { useState } from "react";
import { formatUsd } from "@/domain/money";
import { formatBaseQty, UOM_LABEL, type Uom } from "@/domain/uom";
import { BTN, INPUT } from "./ui";

export type EditorProduct = {
  id: number;
  sku: string;
  name: string;
  available: number;
  uoms: { uom: Uom; factorToBase: number; priceCents: number }[];
};

export type EditorLine = { productId: number; uom: Uom; qty: number; palletCount?: number };

type Row = { key: number; productId: number | ""; uom: Uom; qty: string; pallet: string };

let nextKey = 1;
const emptyRow = (): Row => ({ key: nextKey++, productId: "", uom: "CARTON", qty: "1", pallet: "" });

/**
 * Bảng nhập dòng hàng cho đơn bán và đơn nhập. Gửi lên server qua input ẩn `lines` (JSON);
 * server tự tính lại giá và quy đổi, số hiển thị ở đây chỉ để tham khảo.
 */
export function LinesEditor({
  products,
  initial,
  mode,
}: {
  products: EditorProduct[];
  initial?: EditorLine[];
  mode: "sale" | "purchase";
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial && initial.length > 0
      ? initial.map((l) => ({
          key: nextKey++,
          productId: l.productId,
          uom: l.uom,
          qty: String(l.qty),
          pallet: l.palletCount ? String(l.palletCount) : "",
        }))
      : [emptyRow()],
  );

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const resolved = rows.map((r) => {
    const product = products.find((p) => p.id === r.productId);
    const uom = product?.uoms.find((u) => u.uom === r.uom);
    const qty = /^\d+$/.test(r.qty) ? Number(r.qty) : 0;
    return { row: r, product, uom, qty };
  });

  const payload = resolved
    .filter((x) => x.product && x.uom)
    .map((x) => ({
      productId: x.product!.id,
      uom: x.row.uom,
      qty: x.row.qty,
      ...(mode === "purchase" && x.row.pallet ? { palletCount: x.row.pallet } : {}),
    }));
  const total = resolved.reduce((sum, x) => sum + (x.uom ? x.qty * x.uom.priceCents : 0), 0);

  return (
    <div>
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="min-w-56">Sản phẩm</th>
              <th className="w-28">Đơn vị</th>
              <th className="w-24">Số lượng</th>
              {mode === "sale" ? (
                <>
                  <th className="w-24 text-right">Đơn giá</th>
                  <th className="w-28 text-right">Thành tiền</th>
                </>
              ) : (
                <th className="w-24">Số pallet</th>
              )}
              <th className="w-48">Quy đổi / tồn khả dụng</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {resolved.map(({ row, product, uom, qty }, index) => {
              const base = uom ? qty * uom.factorToBase : 0;
              const short = mode === "sale" && product && base > product.available;
              return (
                <tr key={row.key} className="border-t border-slate-100 align-top" data-line={index}>
                  <td>
                    <select
                      aria-label="Sản phẩm"
                      className={INPUT}
                      value={row.productId}
                      onChange={(e) => {
                        const id = e.target.value ? Number(e.target.value) : "";
                        const p = products.find((x) => x.id === id);
                        const keep = p?.uoms.some((u) => u.uom === row.uom);
                        update(row.key, { productId: id, uom: keep ? row.uom : (p?.uoms.at(-1)?.uom ?? "UNIT") });
                      }}
                    >
                      <option value="">Chọn sản phẩm…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {p.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      aria-label="Đơn vị"
                      className={INPUT}
                      value={row.uom}
                      disabled={!product}
                      onChange={(e) => update(row.key, { uom: e.target.value as Uom })}
                    >
                      {(product?.uoms ?? []).map((u) => (
                        <option key={u.uom} value={u.uom}>
                          {UOM_LABEL[u.uom]} ({u.factorToBase})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      aria-label="Số lượng"
                      className={INPUT}
                      inputMode="numeric"
                      value={row.qty}
                      onChange={(e) => update(row.key, { qty: e.target.value })}
                    />
                  </td>
                  {mode === "sale" ? (
                    <>
                      <td className="text-right tabular-nums">{uom ? formatUsd(uom.priceCents) : "—"}</td>
                      <td className="text-right font-medium tabular-nums">{uom ? formatUsd(qty * uom.priceCents) : "—"}</td>
                    </>
                  ) : (
                    <td>
                      <input
                        aria-label="Số pallet"
                        className={INPUT}
                        inputMode="numeric"
                        value={row.pallet}
                        onChange={(e) => update(row.key, { pallet: e.target.value })}
                      />
                    </td>
                  )}
                  <td className={`text-xs ${short ? "font-medium text-red-700" : "text-slate-600"}`}>
                    {product && uom ? (
                      <>
                        = {base} lẻ
                        <br />
                        Khả dụng: {formatBaseQty(Math.max(product.available, 0), product.uoms)}
                        {short && " (thiếu hàng)"}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-label="Xoá dòng"
                      className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-red-700"
                      onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== row.key) : rs))}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <button type="button" className={BTN.secondary} onClick={() => setRows((rs) => [...rs, emptyRow()])}>
          + Thêm dòng
        </button>
        {mode === "sale" && (
          <p className="text-sm">
            Tổng cộng: <span className="text-base font-semibold tabular-nums">{formatUsd(total)}</span>
          </p>
        )}
      </div>
    </div>
  );
}
