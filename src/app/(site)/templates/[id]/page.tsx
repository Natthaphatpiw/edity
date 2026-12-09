import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton, TemplateDetail } from "@/components/templates/TemplateDetail";

export const metadata: Metadata = { title: "เทมเพลต" };

export default function TemplatePage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <TemplateDetail />
    </Suspense>
  );
}
