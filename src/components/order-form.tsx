import Link from "next/link";
import { saveOrderAction } from "@/app/actions/orders";
import { ActionForm, SubmitButton } from "./action-form";
import { LinesEditor, type EditorLine, type EditorProduct } from "./lines-editor";
import { BTN, Card, Field, INPUT } from "./ui";

type Props = {
  products: EditorProduct[];
  customers: { id: number; name: string; code: string }[];
  channel: "WHOLESALE" | "ECOMMERCE";
  /** Có `edit` nghĩa là đang sửa đơn nháp: chỉ sửa được dòng hàng và ghi chú. */
  edit?: { orderId: number; lines: EditorLine[]; note: string | null };
};

export function OrderForm({ products, customers, channel, edit }: Props) {
  return (
    <ActionForm action={saveOrderAction} className="space-y-4" hidden={edit ? { orderId: edit.orderId } : { channel }}>
      {!edit && channel === "WHOLESALE" && (
        <Card title="Khách hàng">
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label="Khách sỉ">
              <select name="customerId" className={INPUT} defaultValue="">
                <option value="">Chọn khách hàng…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Địa chỉ giao hàng" hint="Để trống sẽ lấy địa chỉ của khách.">
              <input name="shipTo" className={INPUT} />
            </Field>
          </div>
        </Card>
      )}
      {!edit && channel === "ECOMMERCE" && (
        <Card title="Thông tin đơn sàn">
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label="Sàn">
              <input name="platform" className={INPUT} list="platforms" defaultValue="Walmart" />
              <datalist id="platforms">
                <option value="Walmart" />
                <option value="Amazon" />
                <option value="TikTok Shop" />
                <option value="Shopee" />
              </datalist>
            </Field>
            <Field label="Mã đơn trên sàn" hint="Dùng để chặn nhập trùng.">
              <input name="externalOrderId" className={INPUT} />
            </Field>
            <Field label="Tên người mua">
              <input name="buyerName" className={INPUT} />
            </Field>
            <Field label="Địa chỉ giao hàng (Ship to)">
              <input name="shipTo" className={INPUT} />
            </Field>
            <Field label="Địa chỉ thanh toán (Bill to)" hint="Để trống sẽ dùng địa chỉ giao hàng.">
              <input name="billTo" className={INPUT} />
            </Field>
          </div>
        </Card>
      )}
      <Card title="Dòng hàng">
        <div className="p-4">
          <LinesEditor products={products} initial={edit?.lines} mode="sale" />
        </div>
      </Card>
      <Card>
        <div className="p-4">
          <Field label="Ghi chú">
            <input name="note" className={INPUT} defaultValue={edit?.note ?? ""} />
          </Field>
        </div>
      </Card>
      <div className="flex gap-2">
        <SubmitButton name="save-order">
          {edit ? "Lưu thay đổi" : channel === "ECOMMERCE" ? "Nhập đơn sàn" : "Lưu đơn nháp"}
        </SubmitButton>
        <Link href={edit ? `/orders/${edit.orderId}` : "/orders"} className={BTN.secondary}>
          Quay lại
        </Link>
      </div>
    </ActionForm>
  );
}
