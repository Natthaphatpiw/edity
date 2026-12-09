"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/util/format";
import { NAV, isActive } from "./nav";

export function NavLinksStatic() {
  return <NavLinksView path="" />;
}

export function NavLinks() {
  return <NavLinksView path={usePathname()} />;
}

function NavLinksView({ path }: { path: string }) {
  return (
    <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 md:flex">
      {NAV.map((n) => {
        const on = isActive(path, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative rounded-full px-3.5 py-2 text-[15px] font-medium transition-colors",
              on ? "text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {n.label}
            {on && <span aria-hidden className="absolute bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-lime ring-1 ring-lime-deep/40" />}
          </Link>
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {NAV.map((n) => {
          const on = isActive(path, n.href);
          const Icon = n.icon;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", on ? "text-ink" : "text-muted")}
              >
                <span className={cn("grid h-7 w-11 place-items-center rounded-full", on && "bg-lime-tint")}>
                  <Icon size={19} strokeWidth={on ? 2.2 : 1.8} />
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
