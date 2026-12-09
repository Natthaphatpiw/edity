import type { Metadata } from "next";
import { Suspense } from "react";
import { TemplateMaker } from "@/components/templates/TemplateMaker";

export const metadata: Metadata = { title: "สร้างเทมเพลตด้วย AI" };

export default function NewTemplatePage() {
  return (
    <Suspense>
      <TemplateMaker />
    </Suspense>
  );
}
