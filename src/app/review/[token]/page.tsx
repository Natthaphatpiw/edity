import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewRoom } from "@/components/review/ReviewRoom";

// the address is the key to somebody's unfinished work: never listed, never sent on as a referrer
export const metadata: Metadata = { title: "ตรวจคลิป", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-white" aria-busy />}>
      <ReviewRoom />
    </Suspense>
  );
}
