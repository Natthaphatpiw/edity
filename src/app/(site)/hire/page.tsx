import type { Metadata } from "next";
import { Suspense } from "react";
import { HireBrowse, HireFromUrl } from "@/components/market/HireBrowse";

export const metadata: Metadata = { title: "จ้างครีเอเตอร์" };

export default function HirePage() {
  // the category in the address is only known in the browser; until then the page shows unfiltered
  return (
    <Suspense fallback={<HireBrowse />}>
      <HireFromUrl />
    </Suspense>
  );
}
