import type { Metadata } from "next";
import { Suspense } from "react";
import { CreatorPage } from "@/components/market/CreatorPage";
import { SplitSkeleton } from "@/components/market/Shape";

export const metadata: Metadata = { title: "โปรไฟล์ครีเอเตอร์" };

export default function Page() {
  return (
    <Suspense fallback={<SplitSkeleton />}>
      <CreatorPage />
    </Suspense>
  );
}
