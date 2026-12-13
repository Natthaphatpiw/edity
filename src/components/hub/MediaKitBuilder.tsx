"use client";

/** Creator Hub → media kit: the link to put in a bio, how the page looks, and which brands came. */
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { BrandViewRadar, HubProfile, PublicMediaKit, Service } from "@/lib/api/types";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { KitDesign } from "@/components/mediakit/KitDesign";
import { KitRadar } from "@/components/mediakit/KitRadar";
import { LinkQr } from "@/components/mediakit/LinkQr";
import { Chips, Empty } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

export function MediaKitBuilder() {
  const profile = useApi<HubProfile>("/v1/hub/profile");
  const cr = profile.data?.creator;
  const kit = useApi<PublicMediaKit>(cr ? `/v1/mediakit/${encodeURIComponent(cr.handle)}` : null);
  const services = useApi<{ items: Service[] }>(cr ? "/v1/hub/services" : null);
  const radar = useApi<BrandViewRadar>(cr ? "/v1/mediakit/hub/radar" : null);
  const [tab, setTab] = useState<"design" | "brands">("design");
  const fresh = radar.data?.inquiries.filter((q) => q.status === "new").length ?? 0;

  const failed = profile.error ?? (tab === "design" ? (kit.error ?? services.error) : radar.error);
  const retry = () => [profile, kit, services, radar].forEach((x) => x.error && x.reload());

  return (
    <Page>
      <PageHead title="มีเดียคิท" sub="หน้าเดียวที่รวมผลงาน ตัวเลข และราคา แปะลิงก์ไว้ในโปรไฟล์ TikTok หรือส่งให้แบรนด์ได้ทันที" />
      {profile.data && !cr ? (
        <div className="mt-7">
          <Empty title="ต้องมีโปรไฟล์ครีเอเตอร์ก่อน" action={<ButtonLink href="/hub/profile">ไปกรอกโปรไฟล์</ButtonLink>}>
            มีเดียคิทใช้ชื่อ รูป ผลงาน และช่องทางจากโปรไฟล์ กรอกครั้งเดียวใช้ได้ทั้งสองที่
          </Empty>
        </div>
      ) : (
        <>
          {cr && <LinkBar handle={cr.handle} draft={cr.status !== "published"} />}
          <div className="mt-8">
            <Chips
              single
              label="ส่วนของมีเดียคิท"
              options={[
                ["design", "แต่งหน้า"],
                ["brands", fresh ? `แบรนด์ที่สนใจ (${fresh} ใหม่)` : "แบรนด์ที่สนใจ"],
              ] as const}
              value={[tab]}
              onChange={(v) => setTab(v[0])}
            />
          </div>
          <div className="mt-7">
            {failed ? (
              <>
                <Problem>{failed}</Problem>
                <Button size="sm" variant="line" className="mt-3" onClick={retry}>
                  ลองอีกครั้ง
                </Button>
              </>
            ) : tab === "design" && kit.data && services.data ? (
              <KitDesign kit={kit.data} services={services.data.items} onSaved={kit.reload} />
            ) : tab === "brands" && radar.data ? (
              <KitRadar radar={radar.data} onChange={radar.reload} />
            ) : (
              <div role="status" aria-label="กำลังโหลด" className="h-[46vh] animate-pulse rounded-[16px] bg-n-50" />
            )}
          </div>
        </>
      )}
    </Page>
  );
}

/** where the page lives; the address is known only in the browser */
function LinkBar({ handle, draft }: { handle: string; draft: boolean }) {
  const origin = useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => "",
  );
  const url = origin && `${origin}/m/${handle}`;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      document.querySelector<HTMLInputElement>("#kit-link")?.select();
    }
  };
  return (
    <section aria-label="ลิงก์ของคุณ" className="mt-7 flex flex-col gap-6 rounded-[16px] border border-line px-5 py-5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <label htmlFor="kit-link" className="text-[14px] font-semibold">
          ลิงก์ของคุณ
        </label>
        <input id="kit-link" readOnly value={url.replace(/^https?:\/\//, "")} onFocus={(e) => e.target.select()} className="mt-1 block w-full truncate bg-transparent text-[1.2rem] font-bold focus:outline-none" />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void copy()}>
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
          </Button>
          <a href={`/m/${handle}`} target="_blank" rel="noreferrer" className={buttonClass("line", "sm")}>
            เปิดหน้าจริง <ArrowUpRight size={15} />
          </a>
        </div>
        {draft && (
          <p className="mt-3 rounded-[12px] bg-warn-tint px-4 py-2.5 text-[14.5px]">
            ตอนนี้มีแค่คุณที่เปิดลิงก์นี้ได้{" "}
            <Link href="/hub/profile" className="font-semibold underline underline-offset-4">
              เปิดโปรไฟล์ก่อน
            </Link>{" "}
            แล้วคนอื่นจะเห็น
          </p>
        )}
      </div>
      {url && <LinkQr url={url} name={`edity-${handle}`} className="mx-auto w-[148px] shrink-0 sm:mx-0" />}
    </section>
  );
}
