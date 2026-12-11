"use client";

import { BTN } from "./ui";

export function PrintButton() {
  return (
    <button type="button" className={BTN.primary} onClick={() => window.print()}>
      In hoá đơn
    </button>
  );
}
