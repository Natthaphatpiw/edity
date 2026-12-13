"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Banknote, Coins, House, ScrollText, SlidersHorizontal, Users, Wallet, type LucideIcon } from "lucide-react";
import { useSession } from "@/lib/api/session";
import { signInHref } from "@/lib/api/client";
import { cn } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { Initial } from "@/components/shell/AccountButton";
import { MAIN_TARGET, SkipLink } from "@/components/shell/SkipLink";

const ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/admin", label: "ภาพรวม", icon: House },
  { href: "/admin/users", label: "ผู้ใช้", icon: Users },
  { href: "/admin/money", label: "เงินเข้าและออก", icon: Wallet },
  { href: "/admin/revenue", label: "รายได้และราคา", icon: Banknote },
  { href: "/admin/costs", label: "ต้นทุน AI", icon: Coins },
  { href: "/admin/log", label: "บันทึกการแก้ไข", icon: ScrollText },
  { href: "/admin/settings", label: "โมเดลและค่าระบบ", icon: SlidersHorizontal },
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
    <Link href="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-full py-1.5 pl-2 pr-3 text-[13px] font-medium text-ink-2 transition-colors hover:bg-n-100 hover:text-ink">
      <ArrowLeft size={15} />
      กลับไป Edity
    </Link>
  );

  if (!ready) return <div className="min-h-dvh bg-paper" aria-busy />;

  if (!user || !user.isAdmin)
    return (
      <div className="min-h-dvh bg-white">
        <SkipLink />
        <header className="mx-auto flex h-16 max-w-[1100px] items-center gap-4 px-4 sm:px-6">
          <Logo />
          <span className="ml-auto">{back}</span>
        </header>
        <main {...MAIN_TARGET} className="mx-auto max-w-[620px] px-4 pb-16 pt-16 sm:px-6">
          <h1 className="text-[1.6rem] font-bold">หน้าผู้ดูแลระบบ</h1>
          <p className="mt-2 text-[15px] text-ink-2">
            {user
              ? "บัญชีนี้ไม่ได้เป็นผู้ดูแลระบบ ถ้าคุณดูแล Edity ให้เปิดสิทธิ์ผู้ดูแลให้บัญชีนี้ในฐานข้อมูลก่อน"
              : "เข้าสู่ระบบด้วยบัญชีผู้ดูแลเพื่อดูภาพรวมของระบบ ต้นทุน AI และจัดการผู้ใช้"}
          </p>
          {!user && (
            <div className="mt-6">
              <ButtonLink href={signInHref(path)}>เข้าสู่ระบบ</ButtonLink>
            </div>
          )}
        </main>
      </div>
    );

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line-2 bg-white px-3 pb-4 pt-4 lg:flex">
        <div className="px-2">
          <Logo />
        </div>
        <div className="mt-3">{back}</div>
        <p className="mt-6 px-3 text-[15px] font-bold">ผู้ดูแลระบบ</p>
        <nav aria-label="ผู้ดูแลระบบ" className="mt-2 grid gap-0.5">
          {ITEMS.map((n) => {
            const on = isOn(path, n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[14.5px] transition-colors",
                  on ? "bg-n-100 font-semibold text-ink" : "font-medium text-ink-2 hover:bg-n-50 hover:text-ink",
                )}
              >
                <Icon size={17} strokeWidth={on ? 2.1 : 1.8} className="shrink-0" />
                <span className="min-w-0 truncate">{n.label}</span>
                {on && <span aria-hidden className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-lime ring-1 ring-lime-deep/40" />}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-line-2 pt-3">
          <Link href="/account" className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 hover:bg-n-50">
            <Initial name={user.name} image={user.image} size={28} />
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-medium">{user.name}</span>
              <span className="block text-[12px] text-ink-2">ผู้ดูแลระบบ</span>
            </span>
          </Link>
        </div>
      </aside>

      <div className="sticky top-0 z-30 border-b border-line-2 bg-white/95 backdrop-blur lg:hidden">
        <div className="flex h-13 items-center gap-2 px-3">
          {back}
          <span className="ml-1 truncate text-[15px] font-bold">ผู้ดูแลระบบ</span>
        </div>
        <nav aria-label="ผู้ดูแลระบบ" className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
          {ITEMS.map((n) => {
            const on = isOn(path, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[14px] font-medium",
                  on ? "bg-ink text-white" : "text-ink-2 hover:bg-n-100 hover:text-ink",
                )}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <main {...MAIN_TARGET} className="min-w-0">
        {children}
      </main>
    </div>
  );
}

/** page width and heading of an admin page */
export function AdminPage({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-24 pt-6 sm:px-8 md:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.6rem] font-bold leading-tight md:text-[1.8rem]">{title}</h1>
          {sub && <p className="mt-1.5 max-w-[70ch] text-[15px] text-ink-2">{sub}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
