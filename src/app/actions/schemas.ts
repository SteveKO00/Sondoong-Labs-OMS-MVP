import { z } from "zod";
import { DomainError } from "@/domain/errors";
import { UOMS } from "@/domain/uom";

export const idSchema = z.coerce.number({ error: "Thiếu mã chứng từ" }).int().positive();

const qty = z.coerce.number({ error: "Số lượng phải là số" }).int("Số lượng phải là số nguyên").positive("Số lượng phải lớn hơn 0");

export const orderLinesSchema = z
  .array(z.object({ productId: idSchema, uom: z.enum(UOMS), qty }))
  .min(1, "Phải có ít nhất 1 dòng hàng");

export const poLinesSchema = z
  .array(
    z.object({
      productId: idSchema,
      uom: z.enum(UOMS),
      qty,
      palletCount: z.coerce.number().int().min(0).optional(),
    }),
  )
  .min(1, "Phải có ít nhất 1 dòng hàng");

export function parseJsonField(fd: FormData, name: string): unknown {
  try {
    return JSON.parse(String(fd.get(name) ?? ""));
  } catch {
    throw new DomainError("Dữ liệu dòng hàng không hợp lệ.");
  }
}

export function text(fd: FormData, name: string): string {
  return String(fd.get(name) ?? "").trim();
}

export function optionalText(fd: FormData, name: string): string | undefined {
  return text(fd, name) || undefined;
}
