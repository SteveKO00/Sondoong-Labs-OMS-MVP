import Link from "next/link";
import { Badge, BTN, Card, PageHeader, TableWrap, TextLink } from "@/components/ui";
import { formatUsd } from "@/domain/money";
import { can } from "@/lib/permissions";
import { getRole } from "@/lib/role";
import { getDb } from "@/server/db/client";
import { listProducts } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const [role, products] = await Promise.all([getRole(), listProducts(getDb(), { includeInactive: true })]);
  const canWrite = can(role, "catalog.write");
  const price = (p: (typeof products)[number], uom: string) => {
    const u = p.uoms.find((x) => x.uom === uom);
    return u ? (
      <>
        {formatUsd(u.priceCents)}
        {uom !== "UNIT" && <span className="block text-xs text-slate-500">{u.factorToBase} lẻ</span>}
      </>
    ) : (
      "—"
    );
  };
  return (
    <div>
      <PageHeader title="Sản phẩm & bảng giá" subtitle="Giá theo từng đơn vị bán: lẻ, lốc, thùng (USD).">
        {canWrite && (
          <Link href="/products/new" className={BTN.primary}>
            Thêm sản phẩm
          </Link>
        )}
      </PageHeader>
      <Card>
        <TableWrap>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Sản phẩm</th>
              <th>Thương hiệu</th>
              <th>Quy cách</th>
              <th className="text-right">Giá lẻ</th>
              <th className="text-right">Giá lốc</th>
              <th className="text-right">Giá thùng</th>
              <th className="text-right">Ngưỡng</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} data-product-sku={p.sku}>
                <td className="font-mono">
                  {canWrite ? <TextLink href={`/products/${p.id}`}>{p.sku}</TextLink> : p.sku}
                </td>
                <td>
                  {p.name}
                  {p.nameVi && <span className="block text-xs text-slate-500">{p.nameVi}</span>}
                </td>
                <td>{p.brand}</td>
                <td className="whitespace-nowrap text-slate-600">{p.specText}</td>
                <td className="text-right tabular-nums">{price(p, "UNIT")}</td>
                <td className="text-right tabular-nums">{price(p, "PACK")}</td>
                <td className="text-right tabular-nums" data-col="cartonPrice">{price(p, "CARTON")}</td>
                <td className="text-right tabular-nums">{p.reorderLevel}</td>
                <td>{p.isActive ? <Badge tone="green">Đang bán</Badge> : <Badge tone="gray">Ngừng bán</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
