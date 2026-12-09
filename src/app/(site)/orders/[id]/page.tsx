import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { OrderRoom } from "@/components/market/OrderRoom";

export const metadata: Metadata = { title: "ออเดอร์" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <OrderRoom />
    </Suspense>
  );
}
