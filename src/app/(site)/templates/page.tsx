import type { Metadata } from "next";
import { Suspense } from "react";
import { TemplatesFeed } from "@/components/templates/TemplatesFeed";

export const metadata: Metadata = { title: "เทมเพลต" };

export default function TemplatesPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy />}>
      <TemplatesFeed />
    </Suspense>
  );
}
