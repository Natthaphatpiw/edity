import type { ReactNode } from "react";
import Link from "next/link";
import { Dash } from "@/components/ui/Marks";
import { LEGAL, filled } from "@/lib/site/legal";

/** the frame of the terms and privacy pages: one reading column, sections split by hairlines */
export function LegalDoc({ title, lead, other, children }: { title: string; lead: string; other: { href: string; label: string }; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-[760px] px-4 pb-6 pt-10 sm:px-6 md:pt-14">
      <h1 className="text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.3rem]">{title}</h1>
      <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-ink-2">{lead}</p>
      {filled(LEGAL.effectiveDate) && <p className="mt-2 text-[14px] text-ink-2">มีผลตั้งแต่ {LEGAL.effectiveDate}</p>}
      <div className="mt-8">{children}</div>
      <p className="border-t border-line-2 pt-6 text-[15px] text-ink-2">
        อ่านต่อ:{" "}
        <Link href={other.href} className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
          {other.label}
        </Link>
      </p>
    </article>
  );
}

export function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 border-t border-line-2 py-8">
      <h2 id={`${id}-h`} className="text-[1.3rem] font-bold leading-snug">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[15.5px] leading-[1.75]">{children}</div>
    </section>
  );
}

/** a plain list; each item is a sentence, so the house dash stands in for a bullet */
export function Points({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <Dash className="mt-[0.82em]" />
          <span className="min-w-0">{it}</span>
        </li>
      ))}
    </ul>
  );
}

/** how to reach the operator: only the lines the owner has filled in; nothing at all when none is */
export function Contact({ before }: { before: string }) {
  if (!filled(LEGAL.email) && !filled(LEGAL.otherContact)) return null;
  return (
    <p>
      {before}{" "}
      {filled(LEGAL.email) && (
        <a href={`mailto:${LEGAL.email}`} className="font-medium underline underline-offset-4 hover:text-sky-deep">
          {LEGAL.email}
        </a>
      )}
      {filled(LEGAL.email) && filled(LEGAL.otherContact) && " หรือ "}
      {filled(LEGAL.otherContact) && LEGAL.otherContact}
    </p>
  );
}

export const B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;
