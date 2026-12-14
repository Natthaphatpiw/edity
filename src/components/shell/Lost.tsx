import Image from "next/image";
import type { ReactNode } from "react";

/** a page that cannot be shown: what happened, and the ways on from here */
export function Lost({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1100px] flex-wrap items-end justify-between gap-x-12 gap-y-8 px-4 pb-10 pt-14 sm:px-6 md:pt-24 short:pt-8">
      <div className="max-w-[46ch]">
        <h1 className="text-3xl font-bold short:text-2xl">{title}</h1>
        <p className="mt-3 text-lg text-ink-2">{children}</p>
        <div className="mt-7 flex flex-wrap gap-3">{actions}</div>
      </div>
      <Image src="/brand/mascot.png" alt="" width={520} height={508} className="pointer-events-none w-[150px] select-none md:w-[220px] short:hidden" />
    </div>
  );
}
