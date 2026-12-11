"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions/_run";
import { BTN } from "./ui";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Form gọi server action và hiện lỗi nghiệp vụ trả về ngay dưới form. */
export function ActionForm({
  action,
  children,
  className,
  hidden,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  hidden?: Record<string, string | number>;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {state?.error && (
        <p role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  name,
  confirm,
}: {
  children: ReactNode;
  variant?: keyof typeof BTN;
  name?: string;
  /** Câu hỏi lại trước thao tác khó hoàn tác (huỷ, reset). */
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={BTN[variant]}
      data-action={name}
      onClick={confirm ? (e) => { if (!window.confirm(confirm)) e.preventDefault(); } : undefined}
    >
      {pending ? "Đang xử lý…" : children}
    </button>
  );
}
