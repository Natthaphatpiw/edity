import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";
import { SkyTop } from "@/components/ui/SkyTop";
import { Star } from "@/components/ui/Star";

/**
 * A moment of the studio with one thing to say (sign in, no credits, it failed, please wait): a single
 * card in the middle of the sky. With `star`, น้อง Edity stands on it: the picture ends where the card begins.
 */
export function Stage({ title, sub, star, children, className }: { title: ReactNode; sub?: ReactNode; star?: boolean; children?: ReactNode; className?: string }) {
  return (
    <>
      <SkyTop tall />
      <div className="wrap pb-10 pt-6 md:pt-10 short:pt-5">
        <div className={cn("mx-auto max-w-[560px]", className)}>
          {star && (
            <div className="flex justify-center overflow-hidden short:hidden">
              <Star size={184} priority className="-mb-13 max-sm:-mb-11 max-sm:!w-40" />
            </div>
          )}
          <section className="card relative text-center sm:!p-9">
            <h1 className="text-2xl font-semibold sm:text-3xl short:text-2xl">{title}</h1>
            {sub && <p className="mx-auto mt-1.5 max-w-[48ch] text-ink-2">{sub}</p>}
            {children}
          </section>
        </div>
      </div>
    </>
  );
}
