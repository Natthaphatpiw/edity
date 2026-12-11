import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { EmployerIntro } from "@/components/employer/EmployerIntro";

export const metadata: Metadata = {
  title: { default: "สำหรับนายจ้าง", template: "%s · สำหรับนายจ้าง" },
  description: "หาครีเอเตอร์ที่เหมาะกับสินค้าของคุณ ลงประกาศงาน และจ่ายผ่าน Safe Pay บน Edity",
};

export default function EmployerLayout({ children }: { children: React.ReactNode }) {
  return (
    // the shell reads the current path; on a route with a dynamic segment that is known only at
    // request time, so it needs a boundary to prerender around
    <Suspense fallback={<div className="min-h-dvh bg-white" aria-busy />}>
      <WorkspaceShell area="employer" intro={<EmployerIntro />}>
        {children}
      </WorkspaceShell>
    </Suspense>
  );
}
