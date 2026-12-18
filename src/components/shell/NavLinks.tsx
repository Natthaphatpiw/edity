"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Duo } from "@/components/ui/Duo";
import { press } from "@/components/ui/Button";
import { cn } from "@/lib/util/format";
import { useWaitingRefresh } from "@/lib/site/waiting";
import { Dropdown, menuRow } from "./Dropdown";
import { MORE, NAV, isActive } from "./nav";
import { WaitingCount } from "./WaitingCount";

export function NavLinksStatic() {
  return <NavLinksView path={null} />;
}

export function NavLinks() {
  const path = usePathname();
  // the one place that asks what is waiting (this menu is mounted at every width)
  useWaitingRefresh(path);
  return <NavLinksView path={path} />;
}

function NavLinksView({ path }: { path: string | null }) {
  return (
    <nav aria-label="เมนูหลัก" className="hidden items-center nav:flex">
      {NAV.map((n) => {
        const on = path !== null && isActive(path, n);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "inline-flex h-12 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[0.9375rem]",
              press,
              on ? "bg-ink font-medium text-white" : "text-n-700 hover:bg-white hover:text-ink",
            )}
          >
            {n.label}
            {n.href === "/hub" && <WaitingCount side="hub" />}
          </Link>
        );
      })}
    </nav>
  );
}

/** the same menu, and the places it leaves out, behind one button on a narrow screen */
export function MenuButton() {
  const path = usePathname();
  return (
    <div className="nav:hidden">
      <Dropdown label="เมนู" button={<Menu size={20} />} buttonClassName={cn("grid size-12 place-items-center rounded-full bg-white shadow-note hover:bg-n-50", press)}>
        {() => (
          <nav aria-label="เมนูหลัก" className="grid gap-0.5">
            {[...NAV, ...MORE].map((n) => (
              <Link key={n.href} href={n.href} aria-current={("also" in n || NAV.includes(n as (typeof NAV)[number])) && isActive(path, n) ? "page" : undefined} className={menuRow}>
                <Duo name={n.icon} size={24} />
                {n.label}
                {n.href === "/hub" && <WaitingCount side="hub" className="ml-auto" />}
                {n.href === "/employer" && <WaitingCount side="employer" className="ml-auto" />}
              </Link>
            ))}
          </nav>
        )}
      </Dropdown>
    </div>
  );
}
