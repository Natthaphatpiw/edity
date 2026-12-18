"use client";

/** Creator Hub → media kit: the link to put in a bio, how the page looks, and which brands came. */
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { BrandViewRadar, HubProfile, PublicMediaKit, Service } from "@/lib/api/types";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { KitDesign } from "@/components/mediakit/KitDesign";
import { KitRadar } from "@/components/mediakit/KitRadar";
import { LinkQr } from "@/components/mediakit/LinkQr";
import { Chips, Empty, inputClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { CopyButton } from "@/components/ui/CopyButton";

export function MediaKitBuilder() {
  const profile = useApi<HubProfile>("/v1/hub/profile");
  const cr = profile.data?.creator;
  const kit = useApi<PublicMediaKit>(cr ? `/v1/mediakit/${encodeURIComponent(cr.handle)}` : null);
  const services = useApi<{ items: Service[] }>(cr ? "/v1/hub/services" : null);
  const radar = useApi<BrandViewRadar>(cr ? "/v1/mediakit/hub/radar" : null);
  const [tab, setTab] = useState<"design" | "brands">("design");
  const fresh = radar.data?.inquiriesNew ?? 0;

  const failed = profile.error ?? (tab === "design" ? (kit.error ?? services.error) : radar.error);
  const retry = () => [profile, kit, services, radar].forEach((x) => x.error && x.reload());

  return (
    <Page>
      <PageHead title="มีเดียคิท" sub="หน้าเดียวที่รวมผลงาน ตัวเลข และราคา แปะลิงก์ไว้ในโปรไฟล์ TikTok หรือส่งให้แบรนด์ได้ทันที" />
      {profile.data && !cr ? (
        <div className="mt-5">
          <Empty icon="user" title="ต้องมีโปรไฟล์ครีเอเตอร์ก่อน" action={<ButtonLink href="/hub/profile">ไปกรอกโปรไฟล์</ButtonLink>}>
            มีเดียคิทใช้ชื่อ รูป ผลงาน และช่องทางจากโปรไฟล์ กรอกครั้งเดียวใช้ได้ทั้งสองที่
          </Empty>
        </div>
      ) : (
        <>
          {cr && <LinkBar handle={cr.handle} draft={cr.status !== "published"} />}
          <div className="mt-6">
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
          <div className="mt-4 md:mt-5">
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
              <Skeleton role="status" aria-label="กำลังโหลด" className="h-[46vh] rounded-3xl" />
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
  return (
    <Card aria-label="ลิงก์ของคุณ" className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
      <div className="min-w-0 flex-1">
        <label htmlFor="kit-link" className="text-xl font-semibold">
          ลิงก์ของคุณ
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <input id="kit-link" readOnly value={url.replace(/^https?:\/\//, "")} onFocus={(e) => e.target.select()} className={`${inputClass} min-w-0 flex-1 basis-[260px] truncate font-medium`} />
          <div className="flex flex-wrap gap-2">
            <CopyButton text={url} label="คัดลอกลิงก์" field="kit-link" variant="ink" size="md" />
            <a href={`/m/${handle}`} target="_blank" rel="noreferrer" className={buttonClass("line")}>
              เปิดหน้าจริง <ArrowUpRight size={17} />
            </a>
          </div>
        </div>
        {draft && (
          <p className="mt-3 rounded-2xl bg-warn-tint px-4 py-3 text-sm">
            ตอนนี้มีแค่คุณที่เปิดลิงก์นี้ได้{" "}
            <Link href="/hub/profile" className="font-medium underline underline-offset-4">
              เปิดโปรไฟล์ก่อน
            </Link>{" "}
            แล้วคนอื่นจะเห็น
          </p>
        )}
      </div>
      {url && <LinkQr url={url} name={`edity-${handle}`} className="mx-auto w-[148px] shrink-0 sm:mx-0" />}
    </Card>
  );
}
