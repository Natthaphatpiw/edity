import type { Metadata } from "next";
import { Suspense } from "react";
import { JobDetail } from "@/components/market/Jobs";
import { SplitSkeleton } from "@/components/market/Shape";

export const metadata: Metadata = { title: "ประกาศงาน" };

export default function Page() {
  return (
    <Suspense fallback={<SplitSkeleton title />}>
      <JobDetail />
    </Suspense>
  );
}
