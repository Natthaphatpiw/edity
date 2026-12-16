import type { Metadata } from "next";
import { Suspense } from "react";
import { ServiceDetail } from "@/components/market/ServiceDetail";
import { SplitSkeleton } from "@/components/market/Shape";

export const metadata: Metadata = { title: "บริการครีเอเตอร์" };

export default function Page() {
  return (
    <Suspense fallback={<SplitSkeleton />}>
      <ServiceDetail />
    </Suspense>
  );
}
