"use client";

/**
 * A job as a post in a feed: who is hiring and when, the words as they were written, the pictures, then
 * what it pays and how to answer. The same card is the preview while a post is being written.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { DEAL_TYPES, MARKET_CATEGORIES, type JobPost } from "@/lib/api/types";
import { JOB_GOAL } from "@/lib/market/labels";
import { ago, baht, cn, count, thDate } from "@/lib/util/format";
import { useMedia } from "@/lib/util/use-media";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ShareButton } from "@/components/ui/CopyButton";
import { Facts } from "@/components/ui/Facts";
import { Mark } from "@/components/ui/Marks";
import { Photos } from "@/components/ui/Photos";
import { PlatformIcon } from "@/components/ui/Platform";
import { Modal } from "@/components/workspace/Modal";
import { NeedProfile, ProposalForm } from "@/components/deals/ProposalForm";
import { adRights, Promoted, Rush } from "@/components/deals/shared";
import { SafetyMenu } from "@/components/safety/SafetyMenu";
import { Face, Verified } from "./Cover";

/** a product swap or commission-only post has no fee to show */
export const budget = (j: Pick<JobPost, "budgetMin" | "budgetMax">) =>
  j.budgetMax <= 0 ? "ไม่มีค่าจ้างเป็นเงิน" : j.budgetMin === j.budgetMax || j.budgetMin <= 0 ? baht(j.budgetMax) : `${baht(j.budgetMin)} ถึง ${baht(j.budgetMax)}`;

export function JobPostCard({ job: j, preview, onBlocked }: { job: JobPost; /** nothing in it can be pressed */ preview?: boolean; onBlocked?: () => void }) {
  const name = j.employer?.name ?? j.brandName;
  const me = useSession((s) => s.user);
  const own = !!me && me.id === j.ownerId;
  return (
    <Card as="article" aria-label={j.title} className={cn("!pb-4", preview && "pointer-events-none")}>
      <header className="flex items-start gap-3">
        <Face name={name} image={j.employer?.logo} size={44} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-medium">
            <span className="truncate">{name}</span>
            {j.employer?.verified && <Verified />}
          </p>
          <Facts className="text-sm text-ink-2">
            {/* counted against the reader's own clock, which the server does not know */}
            <time dateTime={j.createdAt} suppressHydrationWarning>
              {preview ? "เมื่อสักครู่" : ago(j.createdAt)}
            </time>
            {MARKET_CATEGORIES[j.category]}
            {j.goal && j.goal !== "organic" && JOB_GOAL[j.goal].label}
          </Facts>
        </div>
        {!preview && !own && (
          <SafetyMenu className="-mr-2 -mt-1" report={{ target: "job", id: j.id, name: j.title }} reportLabel="รายงานประกาศนี้" person={{ id: j.ownerId, name }} onBlocked={onBlocked} />
        )}
      </header>

      <p className="mt-3 flex gap-2 empty:hidden">
        {j.featured && <Promoted />}
        <Rush job={j} />
      </p>
      <h2 className="mt-3 break-words text-lg font-semibold">
        {preview ? (
          j.title
        ) : (
          <Link href={`/jobs/${j.id}`} className="hover:underline">
            {j.title}
          </Link>
        )}
      </h2>
      <PostText text={j.body} />
      <Photos urls={j.images} of={j.title} className="mt-3" />

      <dl className="tnum mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-n-100 px-4 py-3.5 sm:grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]">
        <Fact name={j.dealType === "retainer" ? DEAL_TYPES.retainer : j.creatorsWanted > 1 ? "งบต่อคน" : "งบ"} className="col-span-2 sm:min-w-max">
          <span className={j.budgetMax > 0 ? "text-lg font-semibold" : undefined}>{preview && j.budgetMax <= 0 && (j.dealType === "paid" || j.dealType === "retainer") ? "ยังไม่ได้ใส่" : budget(j)}</span>
        </Fact>
        <Fact name="ส่งงานภายใน">{thDate(j.due)}</Fact>
        <Fact name="รับ">{j.creatorsWanted} คน</Fact>
        {j.followerMin > 0 && <Fact name="ผู้ติดตาม">{count(j.followerMin)} ขึ้นไป</Fact>}
        {j.sendsProduct && <Fact name="สินค้า">ร้านส่งให้</Fact>}
        {!!j.sparkAdsDays && <Fact name="ยิงแอด">{adRights(j.sparkAdsDays)}</Fact>}
        <Fact name="ลงที่">
          <span className="flex h-6 items-center gap-1.5">
            {j.platforms.map((p) => (
              <PlatformIcon key={p} p={p} size={18} />
            ))}
          </span>
        </Fact>
      </dl>

      {!preview && <Answer job={j} own={own} />}
    </Card>
  );
}

const Fact = ({ name, className, children }: { name: string; className?: string; children: ReactNode }) => (
  <div className={cn("min-w-0", className)}>
    <dt className="text-xs text-ink-2">{name}</dt>
    <dd className="leading-7">{children}</dd>
  </div>
);

/** the poster's own line breaks, four lines of them until asked for the rest */
function PostText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const look = new ResizeObserver(() => setCut(el.scrollHeight > el.clientHeight + 2));
    look.observe(el);
    return () => look.disconnect();
  }, [open, text]);
  return (
    <div className="mt-1 max-w-[68ch]">
      <p ref={ref} className={cn("whitespace-pre-line break-words text-base text-n-700", !open && "line-clamp-4")}>
        {text}
      </p>
      {cut && !open && (
        <button type="button" onClick={() => setOpen(true)} className="-mb-2 inline-flex min-h-11 items-center font-medium text-ink-2 hover:text-ink hover:underline">
          ดูเพิ่มเติม
        </button>
      )}
    </div>
  );
}

/** the foot of a post: how many answered, sharing it, and the creator's own answer opened in place */
function Answer({ job: j, own }: { job: JobPost; own: boolean }) {
  const user = useSession((s) => s.user);
  const canOffer = useSession((s) => s.creator)?.status === "published";
  const wide = useMedia("(min-width: 640px)");
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const applied = j.applied || sent;
  const n = j.proposalCount + (sent && !j.applied ? 1 : 0);
  const form = canOffer ? (
    <ProposalForm
      job={j}
      bare={!wide}
      onSent={() => {
        setSent(true);
        setOpen(false);
      }}
    />
  ) : (
    <NeedProfile />
  );
  return (
    <>
      <div className="mt-3 flex items-center gap-1">
        <p className="tnum mr-auto text-sm text-ink-2">{j.status === "closed" ? "ปิดรับแล้ว" : n > 0 ? `${n.toLocaleString("th-TH")} คนยื่นข้อเสนอ` : "ยังไม่มีคนยื่น"}</p>
        <ShareButton path={`/jobs/${j.id}`} title={j.title} />
        {own ? (
          <ButtonLink href={`/jobs/${j.id}`} variant="line" size="sm" className="!font-semibold">
            ดูข้อเสนอ
          </ButtonLink>
        ) : applied ? (
          <p className={cn("flex min-h-10 items-center gap-1.5 px-2 text-sm font-medium text-good", sent && "pop-in")}>
            <Mark kind="tick" /> ยื่นแล้ว
          </p>
        ) : j.status === "closed" ? null : !user ? (
          <ButtonLink href={signInHref(`/jobs/${j.id}`)} variant="line" size="sm" className="!font-semibold">
            ยื่นข้อเสนอ
          </ButtonLink>
        ) : (
          <Button variant="line" size="sm" className="!font-semibold" aria-expanded={wide ? open : undefined} onClick={() => setOpen(!open)}>
            {open && wide ? "ปิด" : "ยื่นข้อเสนอ"}
          </Button>
        )}
      </div>
      {open && wide && <div className="rise mt-4 border-t border-line-2 pt-5">{form}</div>}
      {open && !wide && (
        <Modal title="ยื่นข้อเสนอ" sub={j.title} onClose={() => setOpen(false)}>
          {form}
        </Modal>
      )}
    </>
  );
}
