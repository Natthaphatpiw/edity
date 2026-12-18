import type { Metadata } from "next";
import { Suspense } from "react";
import type { CreatorProfile } from "@/lib/api/types";
import { readPublic, shareTags } from "@/lib/share-tags";
import { PerRequest } from "@/components/shell/PerRequest";
import { CreatorPage } from "@/components/market/CreatorPage";
import { SplitSkeleton } from "@/components/market/Shape";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const c = (await readPublic<{ creator: CreatorProfile }>(`/v1/market/creators/${encodeURIComponent(id)}`))?.creator;
  if (!c) return { title: "โปรไฟล์ครีเอเตอร์", robots: { index: false } };
  return shareTags({ path: `/hire/creators/${c.handle}`, title: `${c.name} รับงานรีวิวและ UGC`, description: [c.tagline, c.bio].filter(Boolean).join(" ") || "ดูผลงาน แพ็กเกจ และรีวิวจากผู้จ้าง", picture: c.avatar, hidden: c.demo });
}

export default function Page() {
  return (
    <>
      <Suspense fallback={<SplitSkeleton />}>
        <CreatorPage />
      </Suspense>
      <PerRequest />
    </>
  );
}
