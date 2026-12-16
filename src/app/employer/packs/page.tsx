import type { Metadata } from "next";
import { Suspense } from "react";
import { UgcPacksPage } from "@/components/employer/UgcPacksPage";

export const metadata: Metadata = { title: "แพ็กคลิปเหมา" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  // dates on this page are worked out from the current time, so it renders per visit
  return (
    <Suspense fallback={<div className="wrap min-h-[60vh] pt-8" aria-busy />}>
      <UgcPacksPage />
    </Suspense>
  );
}
