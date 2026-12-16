import type { Metadata } from "next";
import { Suspense } from "react";
import { EmployerPlanPage } from "@/components/employer/EmployerPlanPage";

export const metadata: Metadata = { title: "แพ็กเกจ" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  // dates on this page are worked out from the current time, so it renders per visit
  return (
    <Suspense fallback={<div className="wrap min-h-[60vh] pt-8" aria-busy />}>
      <EmployerPlanPage />
    </Suspense>
  );
}
