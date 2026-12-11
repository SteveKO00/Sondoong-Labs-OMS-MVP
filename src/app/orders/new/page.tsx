import Link from "next/link";
import { OrderForm } from "@/components/order-form";
import { PageHeader } from "@/components/ui";
import { loadEditorProducts } from "@/lib/page-helpers";
import { getDb } from "@/server/db/client";
import { listCustomers } from "@/server/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ channel?: string }> }) {
  const channel = (await searchParams).channel === "ECOMMERCE" ? "ECOMMERCE" : "WHOLESALE";
  const db = getDb();
  const [products, customers] = await Promise.all([loadEditorProducts(db), listCustomers(db, "WHOLESALE").then((rows) => rows.filter((c) => c.isActive))]);
  const tab = (active: boolean) =>
    `rounded-full px-3 py-1 text-sm ${active ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`;
  return (
    <div>
      <PageHeader
        title={channel === "ECOMMERCE" ? "Nhập đơn sàn TMĐT" : "Tạo đơn bán sỉ"}
        subtitle={
          channel === "ECOMMERCE"
            ? "Sàn đã thu tiền nên đơn được xác nhận và giữ hàng ngay nếu đủ tồn."
            : "Đơn lưu ở trạng thái nháp, chưa ảnh hưởng tồn kho cho đến khi xác nhận."
        }
      />
      <div className="mb-4 flex gap-1">
        <Link href="/orders/new" className={tab(channel === "WHOLESALE")}>
          Bán sỉ
        </Link>
        <Link href="/orders/new?channel=ECOMMERCE" className={tab(channel === "ECOMMERCE")}>
          Sàn TMĐT
        </Link>
      </div>
      <OrderForm key={channel} products={products} customers={customers} channel={channel} />
    </div>
  );
}
