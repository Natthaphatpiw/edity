import { Children, isValidElement, type ReactNode } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Dash } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { LEGAL, filled } from "@/lib/site/legal";

type PartProps = { id: string; title: string; children: ReactNode };

/** the frame of the terms and privacy pages: the text on one card, the list of its parts beside it (above it, folded, on a phone) */
export function LegalDoc({ title, lead, other, children }: { title: string; lead: string; other: { href: string; label: string }; children: ReactNode }) {
  const parts = Children.toArray(children).flatMap((c) => (isValidElement<Partial<PartProps>>(c) && c.props.id && c.props.title ? [{ id: c.props.id, title: c.props.title }] : []));
  const list = (
    <ol>
      {parts.map((p) => (
        <li key={p.id}>
          <a href={`#${p.id}`} className="-mx-2 flex min-h-10 items-center rounded-xl px-2 py-2 text-sm leading-snug text-n-700 transition-colors hover:bg-n-100 hover:text-ink pointer-coarse:min-h-11">
            {p.title}
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <Page>
      <article>
        <PageHead title={title} sub={lead} />
        {filled(LEGAL.effectiveDate) && <p className="mt-2 text-sm text-n-700">มีผลตั้งแต่ {LEGAL.effectiveDate}</p>}
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card as="aside" className="!py-2 lg:hidden">
            <details>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-medium [&::-webkit-details-marker]:hidden">หัวข้อในหน้านี้</summary>
              <nav aria-label="หัวข้อในหน้านี้" className="pb-2">
                {list}
              </nav>
            </details>
          </Card>
          <Card as="div" className="sm:!px-9 sm:!py-4">
            <div className="mx-auto max-w-[70ch] divide-y divide-line-2">{children}</div>
          </Card>
          <div className="lg:sticky lg:top-28 low:static">
            <Card as="aside" className="max-lg:hidden">
              <h2 className="mb-1.5 font-semibold">หัวข้อในหน้านี้</h2>
              <nav aria-label="หัวข้อในหน้านี้">{list}</nav>
            </Card>
            <p className="px-1 lg:mt-4 lg:px-6">
              อ่านต่อ:{" "}
              <Link href={other.href} className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
                {other.label}
              </Link>
            </p>
          </div>
        </div>
      </article>
    </Page>
  );
}

export function Part({ id, title, children }: PartProps) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 py-7">
      <h2 id={`${id}-h`} className="text-xl font-semibold">
        {title}
      </h2>
      <div className="mt-3 space-y-3 leading-[1.75]">{children}</div>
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
        <a href={`mailto:${LEGAL.email}`} className="font-medium text-sky-deep hover:text-ink hover:underline">
          {LEGAL.email}
        </a>
      )}
      {filled(LEGAL.email) && filled(LEGAL.otherContact) && " หรือ "}
      {filled(LEGAL.otherContact) && LEGAL.otherContact}
    </p>
  );
}

export const B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;
