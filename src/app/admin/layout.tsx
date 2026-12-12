import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: { default: "ผู้ดูแลระบบ", template: "%s · ผู้ดูแลระบบ" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    // the pages read the path and the ?days= range, known only in the browser
    <Suspense fallback={<div className="min-h-dvh bg-paper" aria-busy />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
