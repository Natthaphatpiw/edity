import { Suspense } from "react";
import Link from "next/link";
import { PencilLine } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { AccountButton } from "./AccountButton";
import { BottomNav, BottomNavStatic, NavLinks, NavLinksStatic } from "./NavLinks";
import { SkipLink } from "./SkipLink";
import { WaitingCount } from "./WaitingCount";

export function SiteHeader() {
  return (
    <>
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-line-2 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-4 px-4 sm:px-6 lg:gap-6">
          <Logo />
          <Suspense fallback={<NavLinksStatic />}>
            <NavLinks />
          </Suspense>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/editor"
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:border-n-400 xl:inline-flex"
            >
              <PencilLine size={15} />
              ตัดต่อเอง
            </Link>
            <Link href="/employer" className="hidden items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink sm:inline-flex">
              สำหรับนายจ้าง
              <WaitingCount side="employer" />
            </Link>
            <AccountButton />
          </div>
        </div>
      </header>
      <Suspense fallback={<BottomNavStatic />}>
        <BottomNav />
      </Suspense>
    </>
  );
}
