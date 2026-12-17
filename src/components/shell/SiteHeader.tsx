import { Suspense } from "react";
import { Logo } from "@/components/ui/Logo";
import { AccountButton } from "./AccountButton";
import { MenuButton, NavLinks, NavLinksStatic } from "./NavLinks";
import { SkipLink } from "./SkipLink";
import { WaitingBell } from "./WaitingBell";

/** the floating menu: logo, the main places, and what belongs to this person at the right */
export function SiteHeader() {
  return (
    <>
      <SkipLink />
      <header className="wrap sticky top-[max(1rem,env(safe-area-inset-top))] z-40 mt-4 short:static print:hidden">
        <div className="relative flex h-17 items-center gap-3 rounded-full border-2 border-white bg-[rgb(246_248_250/0.95)] pl-5 pr-2 shadow-lift sm:pl-6 short:h-15">
          <Logo />
          <div className="mx-auto">
            <Suspense fallback={<NavLinksStatic />}>
              <NavLinks />
            </Suspense>
          </div>
          <div className="flex items-center gap-2">
            {/* both read the path to close themselves, known only at request time on a dynamic route */}
            <Suspense fallback={<span className="h-12 w-28 rounded-full bg-white/70" aria-hidden />}>
              <WaitingBell />
              <AccountButton />
              <MenuButton />
            </Suspense>
          </div>
        </div>
      </header>
    </>
  );
}
