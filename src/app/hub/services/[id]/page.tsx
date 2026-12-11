import type { Metadata } from "next";
import { Suspense } from "react";
import { ServiceEdit } from "@/components/hub/ServiceForm";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "แก้ไขบริการ" };

export default function HubServiceEditPage() {
  return (
    <Suspense fallback={null}>
      <ServiceEdit />
    </Suspense>
  );
}
