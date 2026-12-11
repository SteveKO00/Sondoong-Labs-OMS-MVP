import { ProductForm } from "@/components/product-form";
import { PageHeader } from "@/components/ui";
import { loadOr404 } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { getProduct } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const product = await loadOr404((await params).id, (id) => getProduct(db, id));
  return (
    <div>
      <PageHeader title={`Sửa ${product.sku}`} subtitle={product.name} />
      <ProductForm product={product} />
    </div>
  );
}
