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
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div>
        <h1 className="max-w-[20ch] text-3xl font-semibold md:text-5xl short:text-3xl">{title}</h1>
        <p className="mt-3 max-w-[52ch] text-lg text-n-700">{lead}</p>
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <ButtonLink href={signInHref(path)} size="lg">
            เข้าสู่ระบบเพื่อเริ่มใช้
          </ButtonLink>
          <ButtonLink href="/auth/sign-up" variant="line" size="lg">
            สมัครสมาชิกฟรี
          </ButtonLink>
        </div>
        <div className="card mt-8">
          <dl className="divide-y divide-line-2">
            {rows.map(([name, what]) => (
              <div key={name} className="grid grid-cols-1 gap-x-6 gap-y-0.5 py-3.5 first:pt-0 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="font-medium">{name}</dt>
                <dd className="text-ink-2">{what}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line-2 pt-2 text-sm">
            <Link href={more.href} className="inline-flex min-h-11 items-center text-sky-deep hover:text-ink hover:underline">
              {more.label}
            </Link>
          </p>
        </div>
      </div>
      {aside && <div>{aside}</div>}
    </div>
  );
}
