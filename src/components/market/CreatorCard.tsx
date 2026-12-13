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
 * One creator in a list for employers: who they are, the channel that matters most, what they
 * make, what they charge and whether they take work now. The whole card opens the public
 * profile; the star keeps the creator for later.
 */
export function CreatorCardView({ c, onSavedChange }: { c: CreatorCard; onSavedChange?: (saved: boolean) => void }) {
  const [saveError, setSaveError] = useState<string | null>(null);
  const top = topPlatform(c);
  const about = [...c.categories.slice(0, 2).map((k) => MARKET_CATEGORIES[k]), ...c.styles.slice(0, 2).map((k) => CONTENT_STYLES[k])].filter(Boolean);

  return (
    <article className="relative flex h-full flex-col rounded-[16px] border border-line bg-white p-4 transition-colors focus-within:border-n-400 hover:border-n-400">
      <div className="flex items-start gap-3">
        <Initial name={c.name} size={44} image={c.avatar} />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="flex items-center gap-1.5 text-[15.5px] font-semibold leading-snug">
            <Link href={`/hire/creators/${c.handle}`} className="min-w-0 truncate after:absolute after:inset-0 after:rounded-[16px]">
              {c.name}
            </Link>
            {c.verified && <BadgeCheck size={16} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
            {c.demo && <SampleTag className="shrink-0" />}
            {c.boosted && <Promoted />}
          </p>
          <p className="truncate text-[13px] text-ink-2">
            @{c.handle}
            {c.city ? ` · ${c.city}` : ""}
          </p>
        </div>
        <SaveToggle creatorId={c.id} name={c.name} saved={c.saved} onChange={onSavedChange} onError={setSaveError} className="relative z-10 -mr-2 -mt-1.5" />
      </div>

      <p className="mt-3 line-clamp-2 text-[14.5px] leading-snug">{c.tagline || c.bio}</p>

      {top ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13.5px]">
          <span className="inline-flex items-center gap-1.5">
            <PlatformIcon p={top.platform} size={16} />
            <span>
              ผู้ติดตาม <b className="tnum font-semibold">{count(top.followers)}</b>
            </span>
          </span>
          {top.avgViews > 0 && (
            <span className="text-ink-2">
              ยอดดูเฉลี่ย <span className="tnum">{count(top.avgViews)}</span>
            </span>
          )}
          {c.platforms.length > 1 && <span className="text-ink-2">อีก {c.platforms.length - 1} ช่องทาง</span>}
        </p>
      ) : (
        <p className="mt-3 text-[13.5px] text-ink-2">ยังไม่ได้ใส่ช่องทาง</p>
      )}
      {about.length > 0 && <p className="mt-1 line-clamp-2 text-[13px] text-ink-2">{about.join(" · ")}</p>}

      {saveError && (
        <p role="alert" className="relative z-10 mt-2 text-[13px] text-bad">
          {saveError}
        </p>
      )}

      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div className="grid min-w-0 gap-0.5 text-[13px] text-ink-2">
          <CreatorAvailability c={c} className="text-ink" />
          <CreatorRating c={c} />
          {c.score !== undefined && (
            <span>
              Edity Score <b className="tnum font-semibold text-ink">{c.score}</b>/100
            </span>
          )}
        </div>
        {c.rateFrom > 0 ? (
          <p className="shrink-0 text-right">
            <span className="block text-[12px] text-ink-2">เริ่มต้น</span>
            <span className="tnum text-[17px] font-semibold leading-tight">{baht(c.rateFrom)}</span>
          </p>
        ) : (
          <p className="shrink-0 text-right text-[13px] text-ink-2">ยังไม่ระบุราคา</p>
        )}
      </div>
    </article>
  );
}

/** the same footprint as a card while the list loads */
export function CreatorCardSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="กำลังโหลดรายชื่อครีเอเตอร์">
      {Array.from({ length: cards }, (_, i) => (
        <li key={i} className="h-[212px] animate-pulse rounded-[16px] bg-n-100" />
      ))}
    </ul>
  );
}
