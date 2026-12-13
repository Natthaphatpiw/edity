import { AccountButton } from "@/components/shell/AccountButton";
import { MAIN_TARGET, SkipLink } from "@/components/shell/SkipLink";
import { Logo } from "@/components/ui/Logo";

/** a client who has never heard of Edity lands here: the logo and the account, no site navigation */
export default function DealLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-line-2 bg-white">
        <div className="mx-auto flex h-16 max-w-[960px] items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <AccountButton />
        </div>
      </header>
      <main {...MAIN_TARGET} className="min-h-[70vh]">
        {children}
      </main>
    </>
  );
}
