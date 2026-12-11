import Link from "next/link";
import { BTN, Card, PageHeader } from "@/components/ui";
import { UAT_SCENARIOS } from "@/lib/uat-scenarios";

export default function UatPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Kịch bản UAT"
        subtitle="Chín luồng nghiệp vụ để tự kiểm thử. Dữ liệu mẫu có sẵn; bấm Reset dữ liệu demo để làm lại bất cứ lúc nào."
      />
      {UAT_SCENARIOS.map((s) => (
        <Card
          key={s.id}
          title={
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {s.id} · {s.title}
              </span>
              <span className="text-xs font-normal text-slate-500">Vai trò: {s.role}</span>
            </span>
          }
        >
          <div className="grid gap-4 p-4 text-sm md:grid-cols-2" data-uat={s.id}>
            <div>
              <p className="mb-1 font-medium text-slate-700">Các bước</p>
              <ol className="list-decimal space-y-1 pl-5">
                {s.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <Link href={s.start.href} className={`${BTN.secondary} mt-3`}>
                Bắt đầu: {s.start.label}
              </Link>
            </div>
            <div>
              <p className="mb-1 font-medium text-slate-700">Kết quả mong đợi</p>
              <ul className="space-y-1">
                {s.expected.map((e) => (
                  <li key={e}>
                    <label className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1" />
                      <span>{e}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
