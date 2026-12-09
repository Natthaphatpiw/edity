import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { CreatorPage } from "@/components/market/CreatorPage";

export const metadata: Metadata = { title: "โปรไฟล์ครีเอเตอร์" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <CreatorPage />
    </Suspense>
  );
}
