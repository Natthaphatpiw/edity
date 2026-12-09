import type { Metadata } from "next";
import { Suspense } from "react";
import { JobNew } from "@/components/market/Jobs";

export const metadata: Metadata = { title: "ลงประกาศหาครีเอเตอร์" };

export default function NewJobPage() {
  // the form defaults its due date from the current time, so it renders per visit
  return (
    <Suspense fallback={<div className="mx-auto min-h-[60vh] max-w-[760px] px-4 pt-10 sm:px-6" />}>
      <JobNew />
    </Suspense>
  );
}
