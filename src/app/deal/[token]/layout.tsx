import { AccountButton } from "@/components/shell/AccountButton";
import { MAIN_TARGET, SkipLink } from "@/components/shell/SkipLink";
import { Logo } from "@/components/ui/Logo";
import { SkyTop } from "@/components/ui/SkyTop";

/** a client who has never heard of Edity lands here: the logo and the account, no site navigation */
export default function DealLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <SkyTop />
      <SkipLink />
      <header className="wrap sticky top-[max(1rem,env(safe-area-inset-top))] z-40 mt-4 short:static">
        <div className="flex h-17 items-center justify-between gap-3 rounded-full border-2 border-white bg-[rgb(246_248_250/0.95)] pl-5 pr-2 shadow-lift sm:pl-6 short:h-15">
          <Logo />
          <AccountButton />
        </div>
      </header>
      <main {...MAIN_TARGET} className="min-h-[70vh] grow">
        {children}
      </main>
    </div>
  );
}
