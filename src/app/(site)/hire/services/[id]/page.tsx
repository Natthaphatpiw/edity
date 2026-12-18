import type { Metadata } from "next";
import { Suspense } from "react";
import type { CreatorProfile, ServiceCard } from "@/lib/api/types";
import { readPublic, shareTags } from "@/lib/share-tags";
import { PerRequest } from "@/components/shell/PerRequest";
import { baht } from "@/lib/util/format";
import { ServiceDetail } from "@/components/market/ServiceDetail";
import { SplitSkeleton } from "@/components/market/Shape";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const d = await readPublic<{ service: ServiceCard; creator: CreatorProfile }>(`/v1/market/services/${encodeURIComponent(id)}`);
  if (!d) return { title: "บริการครีเอเตอร์", robots: { index: false } };
  const { service: s, creator: c } = d;
  return shareTags({ path: `/hire/services/${s.id}`, title: `${s.title} โดย ${c.name}`, description: `เริ่มต้น ${baht(s.startingPrice)} ${s.description}`, picture: s.cover ?? c.avatar, hidden: c.demo });
}

export default function Page() {
  return (
    <>
      <Suspense fallback={<SplitSkeleton />}>
        <ServiceDetail />
      </Suspense>
      <PerRequest />
    </>
  );
}
