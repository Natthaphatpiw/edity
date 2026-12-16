import type { ReactNode } from "react";
import { SkyTop } from "@/components/ui/SkyTop";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { MAIN_TARGET } from "./SkipLink";

/** every page but the editor: sky, floating header, the page, footer */
export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <SkyTop />
      <SiteHeader />
      <main {...MAIN_TARGET} className="min-h-[60vh] grow">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
