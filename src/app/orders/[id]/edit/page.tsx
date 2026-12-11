import { notFound } from "next/navigation";
import { OrderForm } from "@/components/order-form";
import { PageHeader } from "@/components/ui";
import { loadEditorProducts, loadOr404 } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { getOrder } from "@/server/services/order.service";

export const dynamic = "force-dynamic";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const { order, items } = await loadOr404((await params).id, (id) => getOrder(db, id));
  if (order.status !== "DRAFT") notFound();
  const products = await loadEditorProducts(db);
  return (
    <div>
      <PageHeader title={`Sửa đơn ${order.orderNo}`} subtitle="Chỉ đơn nháp mới sửa được dòng hàng." />
      <OrderForm
        products={products}
        customers={[]}
        channel={order.channel}
        edit={{
          orderId: order.id,
          note: order.note,
          lines: items.map((i) => ({ productId: i.productId, uom: i.uom, qty: i.qty })),
        }}
      />
    </div>
  );
}
