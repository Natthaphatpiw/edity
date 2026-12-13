"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { signInHref } from "@/lib/api/client";
import { ButtonLink } from "@/components/ui/Button";

/**
 * What a workspace is, for someone who has not signed in yet: a heading, one line, the way in,
 * and then what is inside. The buttons come before the list, so a phone shows them without scrolling.
 */
export function Intro({
  title,
  lead,
  rows,
  aside,
  more,
}: {
  title: ReactNode;
  lead: string;
  rows: [name: string, what: string][];
  aside?: ReactNode;
  more: { href: string; label: string };
}) {
  const path = usePathname();
  return (
    <div className="grid gap-10 pt-2 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14 lg:pt-12">
      <div>
        <h1 className="max-w-[18ch] text-balance text-[2.1rem] font-bold leading-[1.15] md:text-[2.7rem]">{title}</h1>
        <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">{lead}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <ButtonLink href={signInHref(path)} size="lg">
            เข้าสู่ระบบเพื่อเริ่มใช้
          </ButtonLink>
          <ButtonLink href="/auth/sign-up" variant="line" size="lg">
            สมัครสมาชิกฟรี
          </ButtonLink>
        </div>
        <dl className="mt-9 divide-y divide-line-2 border-y border-line-2">
          {rows.map(([name, what]) => (
            <div key={name} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-[15px] font-semibold">{name}</dt>
              <dd className="text-[15px] text-ink-2">{what}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[14.5px]">
          <Link href={more.href} className="inline-flex min-h-10 items-center font-medium text-ink underline decoration-n-300 underline-offset-4 hover:decoration-ink">
            {more.label}
          </Link>
        </p>
      </div>
      {aside && <div className="lg:pt-3">{aside}</div>}
    </div>
  );
}
