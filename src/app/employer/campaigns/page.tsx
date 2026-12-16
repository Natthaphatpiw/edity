import type { Metadata } from "next";
import { Suspense } from "react";
import { CampaignsPage } from "@/components/employer/CampaignsPage";

export const metadata: Metadata = { title: "แคมเปญ" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  // the open campaign is in the address (?id=), known only per visit
  return (
    <Suspense fallback={<div className="wrap min-h-[60vh] pt-8" aria-busy />}>
      <CampaignsPage />
    </Suspense>
  );
}
