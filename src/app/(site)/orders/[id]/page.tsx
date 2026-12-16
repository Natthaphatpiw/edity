import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderRoom } from "@/components/market/OrderRoom";
import { SplitSkeleton } from "@/components/market/Shape";

export const metadata: Metadata = { title: "ออเดอร์" };

export default function Page() {
  return (
    <Suspense fallback={<SplitSkeleton title />}>
      <OrderRoom />
    </Suspense>
  );
}
