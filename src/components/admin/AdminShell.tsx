"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useSession } from "@/lib/api/session";
import { signInHref } from "@/lib/api/client";
import { cn } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { Logo } from "@/components/ui/Logo";
import { Tabs } from "@/components/ui/Pick";
import { SkyTop } from "@/components/ui/SkyTop";
import { Initial } from "@/components/shell/AccountButton";
import { MAIN_TARGET, SkipLink } from "@/components/shell/SkipLink";

const ITEMS: { href: string; label: string; icon: DuoName }[] = [
  { href: "/admin", label: "ภาพรวม", icon: "home" },
  { href: "/admin/users", label: "ผู้ใช้", icon: "users" },
  { href: "/admin/reports", label: "รายงานจากผู้ใช้", icon: "megaphone" },
  { href: "/admin/money", label: "เงินเข้าและออก", icon: "wallet" },
  { href: "/admin/revenue", label: "รายได้และราคา", icon: "receipt" },
  { href: "/admin/costs", label: "ต้นทุน AI", icon: "coin" },
  { href: "/admin/log", label: "บันทึกการแก้ไข", icon: "checklist" },
  { href: "/admin/settings", label: "โมเดลและค่าระบบ", icon: "gear" },
];

const isOn = (path: string, href: string) => (href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));

/**
 * Shell of the admin console. Only accounts the server marks as admin see the pages; the API
 * checks again on every call, so this gate is for the visitor, not for safety.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);

  const back = (
    <Link href="/" className="inline-flex h-12 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white pl-3 pr-4 text-sm text-ink-2 shadow-raise transition-colors hover:text-ink">
      <ArrowLeft size={16} aria-hidden />
      กลับไป Edity
    </Link>
  );

  if (!ready)
    return (
      <div className="relative isolate min-h-dvh" aria-busy>
        <SkyTop />
      </div>
    );

  if (!user || !user.isAdmin)
    return (
      <div className="relative isolate min-h-dvh">
        <SkyTop />
        <SkipLink />
        <header className="wrap pt-4">
          <div className="flex h-17 items-center justify-between gap-3 rounded-full border-2 border-white bg-[rgb(246_248_250/0.95)] pl-5 pr-2 shadow-lift sm:pl-6">
            <Logo />
            {back}
          </div>
        </header>
        <main {...MAIN_TARGET} className="wrap pb-16 pt-10 md:pt-16">
          <div className="card mx-auto max-w-[560px] sm:!p-8">
            <Duo name="shield" size={40} />
            <h1 className="mt-5 text-2xl font-semibold">หน้าผู้ดูแลระบบ</h1>
            <p className="mt-2 text-base text-ink-2">
              {user
                ? "บัญชีนี้ไม่ได้เป็นผู้ดูแลระบบ ถ้าคุณดูแล Edity ให้เปิดสิทธิ์ผู้ดูแลให้บัญชีนี้ในฐานข้อมูลก่อน"
                : "เข้าสู่ระบบด้วยบัญชีผู้ดูแลเพื่อดูภาพรวมของระบบ ต้นทุน AI และจัดการผู้ใช้"}
            </p>
            {!user && (
              <div className="mt-6">
                <ButtonLink href={signInHref(path)}>เข้าสู่ระบบ</ButtonLink>
              </div>
            )}
          </div>
        </main>
      </div>
    );

  const current = ITEMS.find((n) => isOn(path, n.href))?.href ?? "";
  return (
    <div className="relative isolate min-h-dvh">
      <SkyTop />
      <SkipLink />
      <div className="mx-auto w-full max-w-[90rem] px-4 sm:px-6 lg:grid lg:grid-cols-[216px_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="card sticky top-4 mt-4 hidden h-[calc(100dvh-2rem)] flex-col overflow-y-auto !p-3 lg:flex">
          <Logo className="px-2.5" />
          <p className="mt-2 px-3 text-sm text-ink-2">ผู้ดูแลระบบ</p>
          <nav aria-label="ผู้ดูแลระบบ" className="mt-2 grid gap-0.5">
            {ITEMS.map((n) => {
              const on = n.href === current;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-2.5 rounded-full px-3 text-[0.9375rem] transition-colors",
                    on ? "bg-ink font-medium text-white" : "text-n-700 hover:bg-n-100 hover:text-ink",
                  )}
                >
                  <Duo name={n.icon} size={20} invert={on} />
                  <span className="min-w-0 truncate">{n.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto grid gap-0.5 pt-4">
            <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-full px-3 text-[0.9375rem] text-n-700 transition-colors hover:bg-n-100 hover:text-ink">
              <ArrowLeft size={18} className="mx-px shrink-0" aria-hidden />
              กลับไป Edity
            </Link>
            <Link href="/account" className="flex items-center gap-2.5 rounded-full bg-n-100 py-2 pl-2 pr-4 transition-colors hover:bg-raise-hover">
              <Initial name={user.name} image={user.image} size={36} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{user.name}</span>
                <span className="block text-xs text-ink-2">ผู้ดูแลระบบ</span>
              </span>
            </Link>
          </div>
        </aside>

        {/* below the rail's width: a floating bar, then the same pages as one row of pills */}
        <header className="pt-4 lg:hidden">
          <div className="flex h-17 items-center gap-3 rounded-full border-2 border-white bg-[rgb(246_248_250/0.95)] pl-5 pr-2 shadow-lift short:h-15">
            <Logo />
            <span className="min-w-0 truncate text-sm text-ink-2 max-[26rem]:sr-only">ผู้ดูแลระบบ</span>
            <span className="ml-auto flex items-center gap-2">
              {back}
              <Link href="/account" aria-label="บัญชีของฉัน" className="rounded-full max-[24rem]:hidden">
                <Initial name={user.name} image={user.image} size={48} />
              </Link>
            </span>
          </div>
          <Tabs label="ผู้ดูแลระบบ" current={current} items={ITEMS} className="mt-3" />
        </header>

        <main {...MAIN_TARGET} className="min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}

/** width and heading of an admin page; denser than the rest of the site */
export function AdminPage({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="@container pb-20 pt-5 lg:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold md:text-3xl">{title}</h1>
          {sub && <p className="mt-1 max-w-[70ch] text-[0.9375rem] text-n-700">{sub}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
    </div>
  );
}
