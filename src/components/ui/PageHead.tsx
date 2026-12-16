import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";

/** the top of a page: what it is, one line of help, and its main action at the right */
export function PageHead({ title, sub, action, className }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-4 short:flex-nowrap short:items-start", className)}>
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold md:text-4xl short:text-2xl">{title}</h1>
        {sub && <p className="mt-1 max-w-[66ch] text-base text-n-700">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2 short:flex-nowrap">{action}</div>}
    </div>
  );
}

/** the block under the header shared by every page: edges, top space, and the 20px rhythm between cards */
export function Page({ children, narrow, className }: { children: ReactNode; narrow?: boolean; className?: string }) {
  return (
    <div className={cn("wrap pb-10 pt-6 md:pt-8 short:pt-5", className)}>
      <div className={cn("@container", narrow && "max-w-[860px]")}>{children}</div>
    </div>
  );
}
