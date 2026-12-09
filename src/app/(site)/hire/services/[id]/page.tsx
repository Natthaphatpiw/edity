import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { ServiceDetail } from "@/components/market/ServiceDetail";

export const metadata: Metadata = { title: "บริการครีเอเตอร์" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ServiceDetail />
    </Suspense>
  );
}
