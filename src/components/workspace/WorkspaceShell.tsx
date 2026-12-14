"use client";

import { type ReactNode, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  BriefcaseBusiness,
  CalendarDays,
  Clapperboard,
  Film,
  HardDrive,
  Handshake,
  House,
  IdCard,
  Layers,
  LayoutTemplate,
  Megaphone,
  Package,
  PackageOpen,
  ReceiptText,
  Search,
  Star,
  Store,
  type LucideIcon,
} from "lucide-react";
import { useSession } from "@/lib/api/session";
import { cn } from "@/lib/util/format";
import { Logo } from "@/components/ui/Logo";
import { Initial } from "@/components/shell/AccountButton";
import { MAIN_TARGET, SkipLink } from "@/components/shell/SkipLink";
import { WaitingCount } from "@/components/shell/WaitingCount";
import { useWaitingRefresh } from "@/lib/site/waiting";

type Item = { href: string; label: string; short: string; icon: LucideIcon };
type Section = { title?: string; items: Item[] };

/** the two workspaces that sit beside the main site, each with its own menu, grouped by what it is for */
export const AREAS = {
  hub: {
    name: "Creator Hub",
    home: "/hub",
    other: { href: "/employer", label: "ไปฝั่งนายจ้าง" },
    sections: [
      { items: [{ href: "/hub", label: "หน้าหลัก", short: "หน้าหลัก", icon: House }] },
      {
        title: "งาน",
        items: [
          { href: "/hub/planner", label: "แพลนเนอร์", short: "แพลนเนอร์", icon: CalendarDays },
          { href: "/hub/deals", label: "งานที่แบรนด์ส่งมา", short: "งานที่ส่งมา", icon: Handshake },
        ],
      },
      {
        title: "คลิป",
        items: [
          { href: "/hub/videos", label: "คลังวิดีโอ", short: "คลังวิดีโอ", icon: Film },
          { href: "/hub/portfolio", label: "ผลงานที่โชว์", short: "ผลงาน", icon: Clapperboard },
        ],
      },
      {
        title: "หน้าร้าน",
        items: [
          { href: "/hub/profile", label: "โปรไฟล์ครีเอเตอร์", short: "โปรไฟล์", icon: IdCard },
          { href: "/hub/services", label: "บริการที่ขาย", short: "บริการ", icon: Store },
          { href: "/hub/mediakit", label: "มีเดียคิท", short: "มีเดียคิท", icon: LayoutTemplate },
        ],
      },
      {
        title: "เงิน",
        items: [
          { href: "/hub/finance", label: "การเงินและภาษี", short: "การเงิน", icon: ReceiptText },
          { href: "/hub/plan", label: "แพ็กเกจ", short: "แพ็กเกจ", icon: HardDrive },
        ],
      },
    ] as Section[],
  },
  employer: {
    name: "สำหรับนายจ้าง",
    home: "/employer",
    other: { href: "/hub", label: "ไป Creator Hub" },
    sections: [
      { items: [{ href: "/employer", label: "หน้าหลัก", short: "หน้าหลัก", icon: House }] },
      {
        title: "หาคนทำคลิป",
        items: [
          { href: "/employer/find", label: "หาครีเอเตอร์", short: "หาครีเอเตอร์", icon: Search },
          { href: "/employer/jobs", label: "ประกาศงาน", short: "ประกาศงาน", icon: Megaphone },
          { href: "/employer/packs", label: "แพ็กคลิปเหมา", short: "แพ็กคลิป", icon: Package },
          { href: "/employer/saved", label: "ครีเอเตอร์ที่เก็บไว้", short: "ที่เก็บไว้", icon: Star },
        ],
      },
      {
        title: "ดูแลงาน",
        items: [
          { href: "/employer/campaigns", label: "แคมเปญ", short: "แคมเปญ", icon: Layers },
          { href: "/employer/orders", label: "ออเดอร์", short: "ออเดอร์", icon: PackageOpen },
        ],
      },
      {
        title: "บัญชี",
        items: [
          { href: "/employer/plan", label: "แพ็กเกจ", short: "แพ็กเกจ", icon: HardDrive },
          { href: "/employer/profile", label: "ข้อมูลนายจ้าง", short: "ข้อมูลร้าน", icon: BriefcaseBusiness },
        ],
      },
    ] as Section[],
  },
} as const;

export type Area = keyof typeof AREAS;

const active = (path: string, href: string, home: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`));

/**
 * Shell of a workspace: its own menu, and always a way back to Edity. A side rail on wide
 * screens; on a phone a top bar with the menu as one scrolling row under it.
 * Signed-out visitors see `intro` (what this place is) instead of the pages.
 */
export function WorkspaceShell({ area, intro, children }: { area: Area; intro: ReactNode; children: ReactNode }) {
  const a = AREAS[area];
  const path = usePathname();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  useWaitingRefresh(path);
  // the other workspace's entry carries what waits there; this one's is on its own home page
  const otherSide = area === "hub" ? "employer" : "hub";

  // on a phone the menu row is wider than the screen: keep the current page's tab in view
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = row.current;
    const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2 });
  }, [path, ready, user]);

  const back = (
    <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 rounded-full py-1.5 pl-2 pr-3 text-sm font-medium text-ink-2 transition-colors hover:bg-n-100 hover:text-ink">
      <ArrowLeft size={15} />
      กลับไป Edity
    </Link>
  );

  if (ready && !user)
    return (
      <div className="min-h-dvh bg-white">
        <SkipLink />
        <header className="mx-auto flex h-16 max-w-[1100px] items-center gap-4 px-4 sm:px-6">
          <Logo />
          <span className="text-base font-semibold">{a.name}</span>
          <span className="ml-auto">{back}</span>
        </header>
        <main {...MAIN_TARGET} className="mx-auto max-w-[1100px] px-4 pb-16 pt-6 sm:px-6">
          {intro}
        </main>
      </div>
    );

  return (
    <div className="min-h-dvh bg-white lg:grid lg:grid-cols-[208px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)]">
      <SkipLink />
      {/* side rail (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line-2 px-3 pb-4 pt-4 lg:flex low:pt-2">
        <div className="px-2">
          <Logo />
        </div>
        <p className="mt-4 px-3 text-base font-bold low:mt-1">{a.name}</p>
        <nav aria-label={a.name} className="mt-2 grid min-h-0 gap-3 overflow-y-auto pb-3 [scrollbar-width:thin] low:gap-0.5">
          {a.sections.map((s, i) => (
            <div key={s.title ?? i} className="grid grid-cols-1 gap-0.5">
              {s.title && <p className="px-3 pb-0.5 text-xs text-muted low:hidden">{s.title}</p>}
              {s.items.map((n) => {
                const on = active(path, n.href, a.home);
                const Icon = n.icon;
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors pointer-coarse:h-10",
                      on ? "bg-n-100 font-semibold text-ink" : "font-medium text-ink-2 hover:bg-n-50 hover:text-ink",
                    )}
                  >
                    <Icon size={17} strokeWidth={on ? 2.1 : 1.8} className="shrink-0" />
                    <span className="min-w-0 truncate">{n.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="mt-auto grid border-t border-line-2 pt-3 low:grid-cols-2 low:pt-1.5 low:[&>a]:px-2 low:[&>a]:text-xs">
          <Link href={a.other.href} className="flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-n-50 hover:text-ink pointer-coarse:min-h-10">
            {a.other.label}
            <WaitingCount side={otherSide} />
          </Link>
          <Link href="/" className="flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-n-50 hover:text-ink pointer-coarse:min-h-10">
            กลับไป Edity
          </Link>
          {user && (
            <Link href="/account" className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-n-50 low:col-span-2 low:py-1">
              <Initial name={user.name} image={user.image} size={28} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{user.name}</span>
                <span className="tnum block text-xs text-ink-2">
                  {user.status === "trial" ? "ทดลองใช้ฟรี" : `${user.credits.toLocaleString("th-TH")} เครดิต`}
                  {user.plan === "pro" && <span className="ml-1.5 rounded-sm bg-lime-tint px-1 font-semibold text-lime-ink">Pro</span>}
                </span>
              </span>
            </Link>
          )}
        </div>
      </aside>

      {/* top bar + menu row (phone and tablet). The bar scrolls away; only the menu row stays */}
      <div className="sticky -top-13 z-30 border-b border-line bg-white lg:hidden">
        <div className="flex h-13 items-center gap-2 px-3">
          {back}
          <span className="ml-1 truncate text-base font-bold">{a.name}</span>
          {user && (
            <Link href="/account" aria-label={`บัญชีของ ${user.name}`} className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full">
              <Initial name={user.name} image={user.image} size={30} />
            </Link>
          )}
        </div>
        <nav ref={row} aria-label={a.name} className="relative flex overflow-x-auto px-1 [scrollbar-width:none]">
          {a.sections.flatMap((s) => s.items).map((n) => {
            const on = active(path, n.href, a.home);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm",
                  on ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-ink-2 hover:text-ink",
                )}
              >
                {n.short}
              </Link>
            );
          })}
          <Link href={a.other.href} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-sm font-medium text-sky-deep hover:underline">
            {a.other.label}
            <WaitingCount side={otherSide} />
          </Link>
        </nav>
      </div>

      <main {...MAIN_TARGET} className="min-w-0">
        {!ready ? <div className="mx-auto min-h-[70vh] max-w-[1040px] px-4 pt-8 sm:px-8" aria-busy /> : children}
      </main>
    </div>
  );
}

/** the top of a workspace page: a heading, one line of help, and the page's main action */
export function PageHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 short:flex-nowrap short:items-start">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[66ch] text-base text-ink-2">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2 short:flex-nowrap">{action}</div>}
    </div>
  );
}

/** page width and padding shared by workspace pages */
export function Page({ children, narrow, className }: { children: ReactNode; narrow?: boolean; className?: string }) {
  return <div className={cn("@container mx-auto px-4 pb-24 pt-6 sm:px-8 md:pt-9 short:pt-5", narrow ? "max-w-[780px]" : "max-w-[1080px]", className)}>{children}</div>;
}
