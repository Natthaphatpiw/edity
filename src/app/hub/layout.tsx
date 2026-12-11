import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { HubIntro } from "@/components/hub/HubIntro";

export const metadata: Metadata = {
  title: { default: "Creator Hub", template: "%s · Creator Hub" },
  description: "ที่ทำงานของครีเอเตอร์บน Edity: โปรไฟล์ที่นายจ้างเห็น บริการที่ขาย ผลงาน คลังวิดีโอ และแพลนเนอร์งานกับรายรับ",
};

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    // the shell reads the current path; on a route with a dynamic segment that is known only at
    // request time, so it needs a boundary to prerender around
    <Suspense fallback={<div className="min-h-dvh bg-white" aria-busy />}>
      <WorkspaceShell area="hub" intro={<HubIntro />}>
        {children}
      </WorkspaceShell>
    </Suspense>
  );
}
