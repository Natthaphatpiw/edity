import type { Metadata } from "next";
import { Suspense } from "react";
import { DealPage, DealSkeleton } from "@/components/deals/DealPage";

// anyone with the link may read the offer, so it must never turn up in a search
export const metadata: Metadata = { title: "ข้อเสนองาน", robots: { index: false, follow: false } };

export default function Page() {
  // the token is only known per request
  return (
    <Suspense fallback={<DealSkeleton />}>
      <DealPage />
    </Suspense>
  );
}
