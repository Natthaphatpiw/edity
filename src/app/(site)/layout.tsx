import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { MAIN_TARGET } from "@/components/shell/SkipLink";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main {...MAIN_TARGET} className="min-h-[60vh]">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
