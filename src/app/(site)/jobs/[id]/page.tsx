import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { JobDetail } from "@/components/market/Jobs";

export const metadata: Metadata = { title: "ประกาศงาน" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <JobDetail />
    </Suspense>
  );
}
