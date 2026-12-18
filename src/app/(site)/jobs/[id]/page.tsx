import type { Metadata } from "next";
import { Suspense } from "react";
import type { JobPost } from "@/lib/api/types";
import { readPublic, shareTags } from "@/lib/share-tags";
import { PerRequest } from "@/components/shell/PerRequest";
import { baht } from "@/lib/util/format";
import { JobDetail } from "@/components/market/Jobs";
import { SplitSkeleton } from "@/components/market/Shape";

type Props = { params: Promise<{ id: string }> };

/** an employer pastes the link of their post into a group: the name of the job has to be there */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const job = (await readPublic<{ job: JobPost }>(`/v1/market/jobs/${encodeURIComponent(id)}`))?.job;
  if (!job) return { title: "ประกาศงาน", robots: { index: false } };
  const pay = job.budgetMax > 0 ? `งบ ${job.budgetMin > 0 && job.budgetMin < job.budgetMax ? `${baht(job.budgetMin)} ถึง ` : ""}${baht(job.budgetMax)}${job.creatorsWanted > 1 ? ` ต่อคน รับ ${job.creatorsWanted} คน` : ""}` : "";
  return shareTags({ path: `/jobs/${job.id}`, title: `${job.title} โดย ${job.brandName}`, description: [pay, job.body].filter(Boolean).join(" "), picture: job.images[0] ?? job.employer?.logo });
}

export default function Page() {
  return (
    <>
      <Suspense fallback={<SplitSkeleton title />}>
        <JobDetail />
      </Suspense>
      <PerRequest />
    </>
  );
}
