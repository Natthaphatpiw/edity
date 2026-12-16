import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";
import { Page } from "@/components/ui/PageHead";
import { Empty } from "@/components/workspace/form";
import type { DuoName } from "@/components/ui/Duo";

/**
 * The shape of a page about one creator, service, job or order: what it is at the left, the card
 * that carries the price and the next step at the right. On a phone the parts follow each other in
 * the order they are written: LEAD, SIDE, REST.
 */
export const SPLIT = "mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-5 md:gap-5 lg:grid-cols-[minmax(0,1fr)_356px] lg:grid-rows-[auto_1fr]";
export const LEAD = "@container grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 md:gap-5 lg:col-start-1";
export const SIDE = "min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1";
export const REST = LEAD;
/** the floating bar that carries the main button on a phone */
export const PHONE_BAR = "mt-5 !flex-nowrap !rounded-full !py-2 !pl-5 !pr-2 lg:hidden short:hidden";

/** where this page sits: the list it came from, then its own name */
export function Crumb({ href, up, children }: { href: string; up: string; children: ReactNode }) {
  return (
    <nav aria-label="ตำแหน่ง" className="-mt-2 text-sm text-n-700">
      <Link href={href} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
        {up}
      </Link>{" "}
      / {children}
    </nav>
  );
}

export function SplitSkeleton({ title }: { title?: boolean }) {
  const block = "animate-pulse rounded-3xl bg-ink/5";
  return (
    <Page>
      <div aria-busy="true" aria-label="กำลังโหลด">
        <div className="h-5 w-40 animate-pulse rounded-full bg-ink/5" />
        {title && <div className="mt-4 h-11 w-2/3 max-w-96 animate-pulse rounded-2xl bg-ink/5" />}
        <div className={SPLIT}>
          <div className={LEAD}>
            <div className={cn(block, "h-64")} />
            <div className={cn(block, "h-80 max-lg:hidden")} />
          </div>
          <div className={cn(SIDE, block, "h-96 w-full")} />
        </div>
      </div>
    </Page>
  );
}

/** the page could not be opened: the server's own words, and a way back */
export function NotHere({ icon, title, children, action }: { icon: DuoName; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Page narrow>
      <Empty icon={icon} title={title} action={action}>
        {children}
      </Empty>
    </Page>
  );
}
