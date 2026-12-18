import type { Metadata } from "next";
import { Suspense } from "react";
import type { Template } from "@/lib/api/types";
import { isSample } from "@/lib/templates/mix";
import { readPublic, shareTags } from "@/lib/share-tags";
import { PerRequest } from "@/components/shell/PerRequest";
import { DetailSkeleton, TemplateDetail } from "@/components/templates/TemplateDetail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const t = (await readPublic<{ template: Template }>(`/v1/templates/${encodeURIComponent(id)}`))?.template;
  if (!t) return { title: "เทมเพลต", robots: { index: false } };
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return shareTags({
    path: `/templates/${t.id}`,
    title: `เทมเพลต ${t.title}`,
    description: t.description || `ใส่คลิป ${t.slotCount} ช่อง ได้คลิปยาว ${Math.round(t.duration)} วินาที`,
    // Edity's own covers are files of this site
    picture: t.cover.startsWith("/") ? new URL(t.cover, site).href : t.cover,
    hidden: isSample(t),
  });
}

export default function TemplatePage() {
  return (
    <>
      <Suspense fallback={<DetailSkeleton />}>
        <TemplateDetail />
      </Suspense>
      <PerRequest />
    </>
  );
}
