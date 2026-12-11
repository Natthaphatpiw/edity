import type { ReactNode } from "react";

/** what a workspace is, for someone who has not signed in yet: a heading, one paragraph, and what is inside */
export function Intro({ title, lead, rows, aside }: { title: ReactNode; lead: string; rows: [name: string, what: string][]; aside?: ReactNode }) {
  return (
    <div className="grid gap-10 pt-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14 lg:pt-12">
      <div>
        <h1 className="max-w-[18ch] text-balance text-[2.1rem] font-bold leading-[1.15] md:text-[2.7rem]">{title}</h1>
        <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">{lead}</p>
        <dl className="mt-8 divide-y divide-line-2 border-y border-line-2">
          {rows.map(([name, what]) => (
            <div key={name} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-[15px] font-semibold">{name}</dt>
              <dd className="text-[15px] text-ink-2">{what}</dd>
            </div>
          ))}
        </dl>
      </div>
      {aside && <div className="lg:pt-3">{aside}</div>}
    </div>
  );
}
