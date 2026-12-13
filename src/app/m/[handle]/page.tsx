import { cache, Suspense } from "react";
import type { Metadata } from "next";
import type { PublicMediaKit as Kit } from "@/lib/api/types";
import { PublicMediaKit } from "@/components/mediakit/PublicMediaKit";
import { count } from "@/lib/util/format";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787").replace(/\/+$/, "");
type Props = { params: Promise<{ handle: string }> };

/** links get pasted as /m/@name too, which arrives escaped */
const bare = (raw: string) => {
  try {
    return decodeURIComponent(raw).replace(/^@/, "");
  } catch {
    return raw;
  }
};

/** once per request, for both the tags and the page; null = not public, not there, or the API is slow (the browser asks again) */
const load = cache(async (handle: string): Promise<Kit | null> => {
  try {
    const res = await fetch(`${API}/v1/mediakit/${encodeURIComponent(handle)}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    return res.ok ? ((await res.json()) as Kit) : null;
  } catch {
    return null;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const kit = await load(bare((await params).handle));
  if (!kit) return { title: "มีเดียคิท", robots: { index: false } };
  const { creator: cr } = kit;
  const name = `${cr.name} รับงานรีวิวและ UGC`;
  const facts = [kit.totalFollowers > 0 && `ผู้ติดตาม ${count(kit.totalFollowers)}`, kit.avgViewsComputed > 0 && `ยอดดูเฉลี่ย ${count(kit.avgViewsComputed)}`].filter(Boolean).join(" · ");
  const description = [cr.mediaKit?.headline || cr.tagline, facts, "ดูผลงาน เรตการ์ด และขอใบเสนอราคาได้ในหน้าเดียว"].filter(Boolean).join(" · ");
  const picture = [cr.avatar, ...kit.topClips.map((c) => c.thumb)].find((x) => x && URL.canParse(x));
  return {
    // a Pro page carries no Edity name, in the tab either
    title: kit.hideBranding ? { absolute: name } : name,
    description,
    alternates: { canonical: `/m/${cr.handle}` },
    robots: cr.demo ? { index: false } : undefined,
    openGraph: { type: "profile", title: name, description, url: `/m/${cr.handle}`, ...(picture ? { images: [picture] } : kit.hideBranding ? { images: [] } : { images: ["/brand/og-edity-v2.jpg"] }) },
    twitter: { card: "summary", title: name, description, ...(picture ? { images: [picture] } : {}) },
  };
}

async function KitFor({ params }: Props) {
  const handle = bare((await params).handle);
  return <PublicMediaKit handle={handle} initial={await load(handle)} />;
}

export default function MediaKitPublicPage(props: Props) {
  return (
    <Suspense
      fallback={
        <p role="status" className="grid min-h-dvh place-items-center text-ink-2">
          กำลังเปิดหน้า…
        </p>
      }
    >
      <KitFor {...props} />
    </Suspense>
  );
}
