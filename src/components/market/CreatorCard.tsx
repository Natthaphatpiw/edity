"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { BadgeCheck, Star } from "lucide-react";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { CreatorCard, PlatformStat } from "@/lib/api/types";
import { CONTENT_STYLES, MARKET_CATEGORIES } from "@/lib/api/types";
import { AVAILABILITY } from "@/lib/market/labels";
import { baht, cn, count } from "@/lib/util/format";
import { buttonClass } from "@/components/ui/Button";
import { Mark, SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { Promoted } from "@/components/deals/shared";

/** the channel an employer looks at first: the one with the most followers */
export const topPlatform = (c: Pick<CreatorCard, "platforms">) =>
  c.platforms.reduce<PlatformStat | null>((m, p) => (!m || p.followers > m.followers ? p : m), null);

/* ---- saved state ----
 * The same creator can be on screen twice (in the AI short list and in the list below it), so
 * what the employer just did is kept here and every star for that creator follows it. */
const changed = new Map<string, boolean>();
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};

function useSaved(key: string, fromServer: boolean) {
  const mine = useSyncExternalStore(
    subscribe,
    () => changed.get(key),
    () => undefined,
  );
  return mine ?? fromServer;
}

/**
 * Keeps a creator for later (PUT/DELETE /v1/employer/saved/:id). The star changes at once and
 * goes back if the server says no; `onError` gets the reason so the caller can show it in words.
 * Renders nothing for a signed-out visitor.
 */
export function SaveToggle({
  creatorId,
  name,
  saved,
  withText,
  onChange,
  onError,
  className,
}: {
  creatorId: string;
  name: string;
  saved?: boolean;
  /** a labelled button instead of the round star */
  withText?: boolean;
  onChange?: (saved: boolean) => void;
  onError?: (message: string | null) => void;
  className?: string;
}) {
  const userId = useSession((s) => s.user?.id);
  const key = `${userId ?? ""}:${creatorId}`;
  const on = useSaved(key, !!saved);
  const [busy, setBusy] = useState(false);
  if (!userId) return null;

  const put = (v: boolean) => {
    changed.set(key, v);
    listeners.forEach((f) => f());
  };
  const toggle = async () => {
    if (busy) return;
    const next = !on;
    put(next);
    onError?.(null);
    setBusy(true);
    try {
      await api(`/v1/employer/saved/${creatorId}`, { method: next ? "PUT" : "DELETE" });
      onChange?.(next);
    } catch (e) {
      put(!next);
      onError?.(`${next ? "เก็บ" : "เอาออก"}ไม่สำเร็จ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const star = <Star size={withText ? 16 : 20} strokeWidth={1.9} className={cn("shrink-0", on && "fill-current")} aria-hidden />;
  if (withText)
    return (
      <button type="button" aria-pressed={on} onClick={() => void toggle()} className={buttonClass("line", "sm", cn("h-10 px-4", className))}>
        {star}
        {on ? "เก็บไว้แล้ว" : "เก็บไว้ก่อน"}
      </button>
    );
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `เอา ${name} ออกจากที่เก็บไว้` : `เก็บ ${name} ไว้ก่อน`}
      title={on ? "เก็บไว้แล้ว กดเพื่อเอาออก" : "เก็บไว้ก่อน"}
      onClick={() => void toggle()}
      className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-n-100", on ? "text-ink" : "text-n-500 hover:text-ink", className)}
    >
      {star}
    </button>
  );
}

/** rating in words and numbers, or that there is none yet (a new creator is not a bad one) */
export function CreatorRating({ c }: { c: Pick<CreatorCard, "rating" | "reviewCount"> }) {
  if (c.reviewCount <= 0) return <span>ยังไม่มีรีวิว</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <Star size={13} className="fill-current text-star" aria-hidden />
      <span className="tnum font-semibold text-ink">{c.rating.toFixed(1)}</span>
      <span className="tnum">({c.reviewCount} รีวิว)</span>
    </span>
  );
}

export function CreatorAvailability({ c, className }: { c: Pick<CreatorCard, "availability">; className?: string }) {
  const av = AVAILABILITY[c.availability] ?? AVAILABILITY.open;
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <Mark kind={av.mark} className={cn("h-4 w-4", av.mark === "tick" && "text-good", av.mark === "strike" && "text-n-500")} />
      {av.label}
    </span>
  );
}

/**
 * One creator in a directory for employers: who they are and what they make, the channel that
 * matters most, and what they charge. Rows line the numbers up, so an employer can compare a
 * dozen people by running an eye down the page. The whole row opens the public profile; the
 * star keeps the creator for later.
 */
export function CreatorRow({ c, onSavedChange }: { c: CreatorCard; onSavedChange?: (saved: boolean) => void }) {
  const [saveError, setSaveError] = useState<string | null>(null);
  const top = topPlatform(c);
  const about = [...c.categories.slice(0, 2).map((k) => MARKET_CATEGORIES[k]), ...c.styles.slice(0, 2).map((k) => CONTENT_STYLES[k])].filter(Boolean);

  return (
    <li className="relative -mx-3 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3.5 gap-y-2.5 rounded-xl px-3 py-4 transition-colors hover:bg-desk-2 @3xl:grid-cols-[auto_minmax(0,1.5fr)_minmax(0,1fr)_7.5rem_auto] @3xl:gap-x-5">
      <Initial name={c.name} size={48} image={c.avatar} />

      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-base font-semibold leading-snug">
          <Link href={`/hire/creators/${c.handle}`} className="min-w-0 truncate after:absolute after:inset-0 after:rounded-xl">
            {c.name}
          </Link>
          {c.verified && <BadgeCheck size={16} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
          {c.demo && <SampleTag className="shrink-0" />}
          {c.boosted && <Promoted />}
        </p>
        <p className="truncate text-sm text-ink-2">
          @{c.handle}
          {c.city && <span className="ml-2.5">{c.city}</span>}
        </p>
        <p className="mt-1.5 line-clamp-2 text-sm leading-snug">{c.tagline || c.bio}</p>
        {about.length > 0 && <p className="mt-1 line-clamp-1 text-sm text-ink-2">{about.join(", ")}</p>}
      </div>

      <div className="col-start-2 grid min-w-0 content-start gap-1 text-sm text-ink-2 @3xl:col-start-3 @3xl:pt-0.5">
        {top ? (
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <PlatformIcon p={top.platform} size={16} />
              <span>
                <b className="tnum font-semibold">{count(top.followers)}</b> ผู้ติดตาม
              </span>
            </span>
            {top.avgViews > 0 && (
              <span>
                ดูเฉลี่ย <span className="tnum">{count(top.avgViews)}</span>
              </span>
            )}
            {c.platforms.length > 1 && <span>อีก {c.platforms.length - 1} ช่องทาง</span>}
          </p>
        ) : (
          <p>ยังไม่ได้ใส่ช่องทาง</p>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <CreatorRating c={c} />
          {c.score !== undefined && (
            <span>
              Edity Score <b className="tnum font-semibold text-ink">{c.score}</b>/100
            </span>
          )}
        </p>
        <CreatorAvailability c={c} />
      </div>

      <p className="tnum col-start-2 text-lg font-semibold leading-tight @3xl:col-start-4 @3xl:pt-0.5 @3xl:text-right">
        {c.rateFrom > 0 ? (
          <>
            <span className="text-xs font-normal text-ink-2 @3xl:mb-0.5 @3xl:block">เริ่มต้น </span>
            {baht(c.rateFrom)}
          </>
        ) : (
          <span className="text-sm font-normal text-ink-2">ยังไม่ระบุราคา</span>
        )}
      </p>

      <SaveToggle
        creatorId={c.id}
        name={c.name}
        saved={c.saved}
        onChange={onSavedChange}
        onError={setSaveError}
        className="relative z-10 col-start-3 row-start-1 -mr-2 -mt-1.5 @3xl:col-start-5"
      />

      {saveError && (
        <p role="alert" className="relative z-10 col-span-full text-sm text-bad">
          {saveError}
        </p>
      )}
    </li>
  );
}

export function CreatorRows({ items, className, busy }: { items: CreatorCard[]; className?: string; busy?: boolean }) {
  return (
    <ul aria-busy={busy} className={cn("divide-y divide-line-2 border-y border-line-2", className)}>
      {items.map((c) => (
        <CreatorRow key={c.id} c={c} />
      ))}
    </ul>
  );
}
