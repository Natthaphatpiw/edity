"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/util/format";
import { useWaitingRefresh } from "@/lib/site/waiting";
import { NAV, isActive } from "./nav";
import { WaitingCount } from "./WaitingCount";

export function NavLinksStatic() {
  return <NavLinksView path="" />;
}

export function NavLinks() {
  const path = usePathname();
  // the one place on site pages that asks what is waiting (this menu is mounted at every width)
  useWaitingRefresh(path);
  return <NavLinksView path={path} />;
}

function NavLinksView({ path }: { path: string }) {
  return (
    <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 lg:flex">
      {NAV.map((n) => {
        const on = isActive(path, n.href);
        return (
          <Fragment key={n.href}>
            {n.apart && <span aria-hidden className="mx-1.5 h-5 w-px bg-line" />}
            <Link
              href={n.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[15px] font-medium transition-colors xl:px-3.5",
                on ? "text-ink" : "text-ink-2 hover:text-ink",
              )}
            >
              {n.label}
              {n.href === "/hub" && <WaitingCount side="hub" />}
              {on && <span aria-hidden className="absolute bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-lime ring-1 ring-lime-deep/40" />}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return <BottomNavView path={path} />;
}
export function BottomNavStatic() {
  return <BottomNavView path="" />;
}

function BottomNavView({ path }: { path: string }) {
  return (
    <nav
      aria-label="เมนูหลัก"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {NAV.map((n) => {
          const on = isActive(path, n.href);
          const Icon = n.icon;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", on ? "text-ink" : "text-ink-2")}
              >
                <span className={cn("relative grid h-7 w-11 place-items-center rounded-full", on && "bg-lime-tint")}>
                  <Icon size={19} strokeWidth={on ? 2.2 : 1.8} />
                  {n.href === "/hub" && <WaitingCount side="hub" className="absolute -right-1 -top-1 ring-2 ring-white" />}
                </span>
                {n.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
