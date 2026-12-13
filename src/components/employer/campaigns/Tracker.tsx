"use client";

/** One row per creator: a table on a wide screen, cards on a phone. Same markup for both. */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BadgeCheck, Check, Copy } from "lucide-react";
import { CAMPAIGN_MEMBER_STATUS, type Campaign, type CampaignMember } from "@/lib/api/types";
import { ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Mark, SampleTag, type MarkKind } from "@/components/ui/Marks";
import { Initial } from "@/components/shell/AccountButton";

export type MemberAction = "hire" | "remove" | "tracking";
const GRID = "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1.15fr)_auto]";
const BEFORE: Partial<Record<CampaignMember["status"], MarkKind>> = { invited: "wait", declined: "strike", applied: "now" };
const linkClass = "inline-flex min-h-10 items-center font-medium underline decoration-n-300 underline-offset-4 hover:decoration-ink xl:min-h-0";

export function Tracker({ campaign, members, onAction }: { campaign: Campaign; members: CampaignMember[]; onAction: (a: MemberAction, m: CampaignMember) => void }) {
  return (
    <div className="rounded-[16px] border border-line bg-white">
      <div aria-hidden className={cn("hidden gap-x-4 border-b border-line-2 px-5 py-2.5 text-[13px] text-ink-2 xl:grid", GRID)}>
        <span>ครีเอเตอร์</span>
        <span>สถานะ</span>
        <span>สินค้า</span>
        <span>ร่างและโพสต์</span>
        <span className="w-[150px]" />
      </div>
      <ul className="divide-y divide-line-2">
        {members.map((m) => (
          <Row key={m.id} campaign={campaign} m={m} onAction={onAction} />
        ))}
      </ul>
    </div>
  );
}

function Row({ campaign, m, onAction }: { campaign: Campaign; m: CampaignMember; onAction: (a: MemberAction, m: CampaignMember) => void }) {
  const o = m.order;
  const c = m.creator;
  const price = o?.price ?? m.price ?? campaign.budgetPerCreator;
  const st = o && m.status !== "shipped" ? ORDER_STATUS[o.status] : null;
  const canShip = !!o && (o.status === "in_progress" || o.status === "revision_requested");

  return (
    <li className={cn("grid gap-x-4 gap-y-3 px-4 py-4 sm:px-5 xl:items-center", GRID)}>
      <div className="flex min-w-0 items-center gap-3">
        <Initial name={c?.name ?? "?"} size={40} image={c?.avatar} />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[15px] font-semibold">
            {c ? (
              <Link href={`/hire/creators/${c.handle}`} className="truncate hover:underline">
                {c.name}
              </Link>
            ) : (
              "ครีเอเตอร์ที่ปิดบัญชีแล้ว"
            )}
            {c?.verified && <BadgeCheck size={15} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
            {c?.demo && <SampleTag className="shrink-0" />}
          </p>
          <p className="text-[13.5px] text-ink-2">
            <span className="tnum">{price > 0 ? baht(price) : "แลกสินค้า"}</span>
            {!o && m.price !== undefined && m.price !== campaign.budgetPerCreator && " ที่ครีเอเตอร์เสนอ"}
          </p>
        </div>
      </div>

      <Cell label="สถานะ">
        <p className="flex items-start gap-1.5 text-[14.5px] font-medium">
          <Mark kind={st?.mark ?? BEFORE[m.status] ?? "now"} className={cn("mt-px h-[18px] w-[18px]", st?.mark === "tick" && "text-good", !o && m.status === "invited" && "text-n-500")} />
          <span>{st?.label ?? CAMPAIGN_MEMBER_STATUS[m.status]}</span>
        </p>
        {o?.dueAt && (o.status === "in_progress" || o.status === "revision_requested") && <p className="mt-0.5 text-[13px] text-ink-2">ส่งร่างภายใน {thDate(o.dueAt)}</p>}
        {!o && m.message && <p className="mt-0.5 line-clamp-3 text-[13.5px] text-ink-2">“{m.message}”</p>}
      </Cell>

      <Cell label="สินค้า" empty={!o || (!campaign.sendsProduct && !o.trackingNo)}>
        {o?.trackingNo ? (
          <p className="text-[14px]">
            {o.carrier && <span className="block text-[13px] text-ink-2">{o.carrier}</span>}
            <CopyText text={o.trackingNo} what="เลขพัสดุ" />
            {canShip && (
              <button type="button" onClick={() => onAction("tracking", m)} className={cn(linkClass, "ml-2 text-[13px] text-ink-2")}>
                แก้
              </button>
            )}
          </p>
        ) : campaign.sendsProduct && canShip ? (
          <Button variant="line" size="sm" className="h-10 xl:h-9" onClick={() => onAction("tracking", m)}>
            ใส่เลขพัสดุ
          </Button>
        ) : (
          <span className="text-[14px] text-ink-2">{o?.status === "awaiting_payment" ? "ส่งได้หลังชำระเงิน" : "-"}</span>
        )}
      </Cell>

      <Cell label="ร่างและโพสต์" empty={!o || (!o.reviewToken && !o.postUrl && !o.sparkCode)}>
        <div className="grid justify-items-start text-[14px] xl:gap-1">
          {o?.reviewToken && (
            <Link href={`/review/${o.reviewToken}`} className={linkClass}>
              เปิดร่างคลิป
            </Link>
          )}
          {o?.postUrl && /^https?:\/\//i.test(o.postUrl) && (
            <a href={o.postUrl} target="_blank" rel="noreferrer" className={linkClass}>
              ดูโพสต์จริง
            </a>
          )}
          {o?.sparkCode && (
            <span className="max-w-full">
              <span className="block text-[13px] text-ink-2">โค้ด Spark Ads</span>
              <CopyText text={o.sparkCode} what="โค้ด Spark Ads" />
            </span>
          )}
        </div>
      </Cell>

      <div className="flex flex-wrap gap-2 xl:w-[150px] xl:flex-col">
        {o ? (
          <ButtonLink href={`/orders/${o.id}`} size="sm" variant={["awaiting_payment", "draft_submitted", "posted"].includes(o.status) ? "ink" : "line"} className="h-10 px-4">
            {o.status === "awaiting_payment" ? (c?.demo ? "ซ้อมจ่าย" : "ชำระคนนี้") : o.status === "draft_submitted" ? "ตรวจร่าง" : o.status === "posted" ? "ยืนยันโพสต์" : "เปิดห้องงาน"}
          </ButtonLink>
        ) : (
          <>
            {m.status === "applied" && campaign.status !== "completed" && (
              <Button size="sm" className="h-10 px-4" onClick={() => onAction("hire", m)}>
                จ้างคนนี้
              </Button>
            )}
            <Button variant="quiet" size="sm" className="h-10" onClick={() => onAction("remove", m)}>
              เอาออก
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

/** a labelled cell; on a phone an empty one is left out instead of showing a dash */
function Cell({ label, empty, children }: { label: string; empty?: boolean; children: ReactNode }) {
  return (
    <div className={cn("min-w-0", empty && "max-xl:hidden")}>
      <p className="mb-0.5 text-[13px] text-ink-2 xl:hidden">{label}</p>
      {empty ? <span className="text-[14px] text-ink-2">-</span> : children}
    </div>
  );
}

function CopyText({ text, what }: { text: string; what: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <button type="button" onClick={() => void copy()} aria-label={`คัดลอก${what} ${text}`} className="inline-flex min-h-10 max-w-full items-center gap-1.5 text-left font-medium hover:text-sky-deep xl:min-h-7">
      <span className="tnum min-w-0 break-all">{state === "failed" ? "คัดลอกไม่ได้ กดค้างที่ข้อความแทน" : text}</span>
      {state === "done" ? <Check size={14} className="shrink-0 text-good" aria-label="คัดลอกแล้ว" /> : <Copy size={14} className="shrink-0 text-ink-2" aria-hidden />}
    </button>
  );
}
