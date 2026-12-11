import type { Metadata } from "next";
import Link from "next/link";
import { resetDemoAction } from "@/app/actions/demo";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { NavLinks, RoleSwitcher } from "@/components/nav";
import { getRole } from "@/lib/role";
import { isDemoMode } from "@/server/services/demo.service";
import "./globals.css";

export const metadata: Metadata = {
  title: "OMS MVP 1.0",
  description: "Order Management System – bản demo UAT",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const role = await getRole();
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white print:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              OMS MVP 1.0
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Demo UAT</span>
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <RoleSwitcher role={role} />
              {isDemoMode() && (
                <ActionForm action={resetDemoAction}>
                  <SubmitButton
                    variant="secondary"
                    name="reset"
                    confirm="Đưa toàn bộ dữ liệu về trạng thái demo ban đầu? Mọi thay đổi đang có sẽ mất."
                  >
                    Reset dữ liệu demo
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
          </div>
        </header>
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 md:flex-row md:gap-6">
          <aside className="shrink-0 md:w-40 print:hidden">
            <NavLinks />
          </aside>
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </body>
    </html>
  );
}
