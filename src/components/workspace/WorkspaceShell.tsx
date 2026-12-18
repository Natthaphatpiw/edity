"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import { useSession } from "@/lib/api/session";
import { chipClass, Tabs } from "@/components/ui/Pick";
import { SiteFrame } from "@/components/shell/SiteFrame";
import { WaitingCount } from "@/components/shell/WaitingCount";
import { Skeleton } from "@/components/ui/Skeleton";

export { Page, PageHead } from "@/components/ui/PageHead";

type Item = { href: string; label: string; short: string };
type Section = { title?: string; items: Item[] };

/** the two workspaces that sit beside the main site, each with its own menu, grouped by what it is for */
export const AREAS = {
  hub: {
    name: "Creator Hub",
    home: "/hub",
    other: { href: "/employer", label: "ไปฝั่งนายจ้าง" },
    sections: [
      { items: [{ href: "/hub", label: "หน้าหลัก", short: "หน้าหลัก" }] },
      {
        title: "งาน",
        items: [
          { href: "/hub/planner", label: "แพลนเนอร์", short: "แพลนเนอร์" },
          { href: "/hub/deals", label: "งานที่แบรนด์ส่งมา", short: "งานที่ส่งมา" },
        ],
      },
      {
        title: "คลิป",
        items: [
          { href: "/hub/videos", label: "คลังวิดีโอ", short: "คลังวิดีโอ" },
          { href: "/hub/portfolio", label: "ผลงานที่โชว์", short: "ผลงาน" },
          { href: "/hub/channel", label: "สถิติช่อง TikTok", short: "สถิติช่อง" },
        ],
      },
      {
        title: "หน้าร้าน",
        items: [
          { href: "/hub/profile", label: "โปรไฟล์ครีเอเตอร์", short: "โปรไฟล์" },
          { href: "/hub/services", label: "บริการที่ขาย", short: "บริการ" },
          { href: "/hub/mediakit", label: "มีเดียคิท", short: "มีเดียคิท" },
        ],
      },
      {
        title: "เงิน",
        items: [
          { href: "/hub/finance", label: "การเงินและภาษี", short: "การเงิน" },
          { href: "/hub/plan", label: "แพ็กเกจ", short: "แพ็กเกจ" },
        ],
      },
    ] as Section[],
  },
  employer: {
    name: "สำหรับนายจ้าง",
    home: "/employer",
    other: { href: "/hub", label: "ไป Creator Hub" },
    sections: [
      { items: [{ href: "/employer", label: "หน้าหลัก", short: "หน้าหลัก" }] },
      {
        title: "หาคนทำคลิป",
        items: [
          { href: "/employer/find", label: "หาครีเอเตอร์", short: "หาครีเอเตอร์" },
          { href: "/employer/jobs", label: "ประกาศงาน", short: "ประกาศงาน" },
          { href: "/employer/packs", label: "แพ็กคลิปเหมา", short: "แพ็กคลิป" },
          { href: "/employer/saved", label: "ครีเอเตอร์ที่เก็บไว้", short: "ที่เก็บไว้" },
        ],
      },
      {
        title: "ดูแลงาน",
        items: [
          { href: "/employer/campaigns", label: "แคมเปญ", short: "แคมเปญ" },
          { href: "/employer/orders", label: "ออเดอร์", short: "ออเดอร์" },
        ],
      },
      {
        title: "บัญชี",
        items: [
          { href: "/employer/plan", label: "แพ็กเกจ", short: "แพ็กเกจ" },
          { href: "/employer/profile", label: "ข้อมูลนายจ้าง", short: "ข้อมูลร้าน" },
        ],
      },
    ] as Section[],
  },
} as const;

export type Area = keyof typeof AREAS;

const active = (path: string, href: string, home: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`));

/**
 * Shell of a workspace: the site's own header, then its pages as one row of pills. The last pill
 * goes to the other side (creator or employer) and carries what waits there.
 * Signed-out visitors see `intro` (what this place is) instead of the pages.
 */
export function WorkspaceShell({ area, intro, children }: { area: Area; intro: ReactNode; children: ReactNode }) {
  const a = AREAS[area];
  const path = usePathname();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const otherSide = area === "hub" ? "employer" : "hub";

  if (ready && !user)
    return (
      <SiteFrame>
        <div className="wrap pb-10 pt-8">{intro}</div>
      </SiteFrame>
    );

  const items = a.sections.flatMap((s) => s.items);
  const current = items.find((n) => active(path, n.href, a.home))?.href ?? "";
  return (
    <SiteFrame>
      <div className="wrap pt-5 short:pt-3">
        <Tabs
          label={a.name}
          current={current}
          items={items.map((n) => ({ href: n.href, label: n.short }))}
          after={
            <Link href={a.other.href} className={chipClass(false, "shrink-0 !bg-transparent !shadow-none hover:!bg-white/60")}>
              <ArrowLeftRight size={15} aria-hidden />
              {a.other.label}
              <WaitingCount side={otherSide} />
            </Link>
          }
        />
      </div>
      {ready ? (
        children
      ) : (
        <div className="wrap min-h-[70vh] pt-8" aria-busy="true" aria-label="กำลังโหลด">
          <Skeleton className="h-10 w-2/3 max-w-72" />
          <Skeleton className="mt-6 h-72 rounded-3xl" />
        </div>
      )}
    </SiteFrame>
  );
}
