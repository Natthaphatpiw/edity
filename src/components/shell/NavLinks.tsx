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
                "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 text-base font-medium transition-colors max-xl:text-sm xl:px-3.5",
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:hidden"
    >
      {/* one column per link, so a new link never drops to a second row */}
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${NAV.length}, minmax(0, 1fr))` }}>
        {NAV.map((n) => {
          const on = isActive(path, n.href);
          const Icon = n.icon;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn("flex min-h-14 flex-col items-center justify-center gap-px whitespace-nowrap text-xs font-medium short:min-h-11 short:flex-row short:gap-1", on ? "text-ink" : "text-ink-2")}
              >
                <span className={cn("relative grid h-7 w-11 max-w-full place-items-center rounded-full short:w-8", on && "bg-lime-tint")}>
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
