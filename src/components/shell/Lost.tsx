import type { ReactNode } from "react";
import { Star } from "@/components/ui/Star";

/** a page that cannot be shown: what happened, and the ways on from here */
export function Lost({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="wrap flex flex-wrap items-center justify-between gap-x-12 gap-y-8 pb-10 pt-14 md:pt-24 short:pt-8">
      <div className="max-w-[46ch]">
        <h1 className="text-3xl font-semibold md:text-4xl short:text-2xl">{title}</h1>
        <p className="mt-3 text-base text-n-700">{children}</p>
        <div className="mt-7 flex flex-wrap gap-3">{actions}</div>
      </div>
      <Star size={240} bob className="max-sm:!w-40 short:hidden" />
    </div>
  );
}
