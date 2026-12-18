"use client";

/**
 * One row per creator. Wide: a table, so the states line up under each other. Narrow: each row
 * stacks its name, its labelled facts and its button. The same markup for both; its page draws the card.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { CAMPAIGN_MEMBER_STATUS, type Campaign, type CampaignMember } from "@/lib/api/types";
import { ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Card";
import { SampleTag } from "@/components/ui/Marks";
import { Initial } from "@/components/shell/AccountButton";
import { Verified } from "@/components/market/Cover";

export type MemberAction = "hire" | "remove" | "tracking";
const GRID = "@5xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.1fr)_9.5rem]";
const linkClass = "-my-2 inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline @5xl:my-0 @5xl:min-h-7";
/** a button without a shape starts where the words above it start */
const quietFirst = "@max-2xl:first:-ml-4";

/** the colour of the state: sky waits for the employer, green is done, red has a problem */
function toneOf(m: CampaignMember, hiring: boolean) {
  const st = m.order?.status;
  if (!st) return m.status === "applied" && hiring ? "sky" : "plain";
  if (st === "completed") return "good";
  if (st === "disputed") return "bad";
  if (m.order?.stuck) return "plain";
  return st === "awaiting_payment" || st === "draft_submitted" || st === "posted" ? "sky" : "plain";
}

export function Tracker({ campaign, members, onAction }: { campaign: Campaign; members: CampaignMember[]; onAction: (a: MemberAction, m: CampaignMember) => void }) {
  return (
    <div className="mt-2">
      <div aria-hidden className={cn("hidden gap-x-5 border-b border-line-2 pb-2 pt-2 text-sm text-ink-2 @5xl:grid", GRID)}>
        <span>ครีเอเตอร์</span>
        <span>สถานะ</span>
        <span>สินค้า</span>
        <span>ร่างและโพสต์</span>
        <span />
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
  const myMove = !!o && !o.stuck && ["awaiting_payment", "draft_submitted", "posted"].includes(o.status);
  const canShip = !!o && (o.status === "in_progress" || o.status === "revision_requested");

  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)] items-center gap-x-5 gap-y-3 py-4 @2xl:grid-cols-[minmax(0,1fr)_auto] @5xl:items-start @5xl:py-3.5", GRID)}>
      <div className="flex min-w-0 items-center gap-3">
        <Initial name={c?.name ?? "?"} size={44} image={c?.avatar} />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-medium">
            {c ? (
              <Link href={`/hire/creators/${c.handle}`} className="truncate hover:underline">
                {c.name}
              </Link>
            ) : (
              "ครีเอเตอร์ที่ปิดบัญชีแล้ว"
            )}
            {c?.verified && <Verified />}
            {c?.demo && <SampleTag className="shrink-0" />}
          </p>
          <p className="text-sm text-ink-2">
            <span className="tnum">{price > 0 ? baht(price) : "แลกสินค้า"}</span>
            {!o && m.price !== undefined && m.price !== campaign.budgetPerCreator && " ที่ครีเอเตอร์เสนอ"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-2.5 @2xl:order-last @2xl:col-span-full @2xl:grid-cols-3 @5xl:order-none @5xl:contents">
        <Cell label="สถานะ">
          <Tag tone={toneOf(m, !campaign.jobRemoved)}>{st?.label ?? CAMPAIGN_MEMBER_STATUS[m.status]}</Tag>
          {o?.dueAt && (o.status === "in_progress" || o.status === "revision_requested") && <p className="mt-1 text-sm text-ink-2">ส่งร่างภายใน {thDate(o.dueAt)}</p>}
          {!o && m.message && <p className="mt-1 line-clamp-3 text-sm text-ink-2">“{m.message}”</p>}
        </Cell>

        <Cell label="สินค้า" empty={!o || (!campaign.sendsProduct && !o.trackingNo)}>
          {o?.trackingNo ? (
            <p className="text-sm">
              {o.carrier && <span className="block text-sm text-ink-2">{o.carrier}</span>}
              <CopyText text={o.trackingNo} what="เลขพัสดุ" />
              {canShip && (
                <button type="button" onClick={() => onAction("tracking", m)} className={cn(linkClass, "ml-2 text-sm")}>
                  แก้
                </button>
              )}
            </p>
          ) : campaign.sendsProduct && canShip ? (
            <Button variant="line" size="sm" onClick={() => onAction("tracking", m)}>
              ใส่เลขพัสดุ
            </Button>
          ) : (
            <span className="text-sm text-ink-2">{o?.status === "awaiting_payment" ? "ส่งได้หลังชำระเงิน" : "-"}</span>
          )}
        </Cell>

        <Cell label="ร่างและโพสต์" empty={!o || (!o.reviewToken && !o.postUrl && !o.sparkCode)}>
          <div className="grid grid-cols-1 justify-items-start text-sm">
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
                <span className="block text-sm text-ink-2">โค้ด Spark Ads</span>
                <CopyText text={o.sparkCode} what="โค้ด Spark Ads" />
              </span>
            )}
          </div>
        </Cell>
      </div>

      <div className="flex flex-wrap gap-2 @max-2xl:pl-[7.25rem] @5xl:flex-col @5xl:items-stretch @5xl:gap-1">
        {o ? (
          <ButtonLink href={`/orders/${o.id}`} size="sm" variant={myMove ? "line" : "quiet"} className={myMove ? undefined : quietFirst}>
            {o.stuck ? "ไปต่อไม่ได้ ดูออเดอร์" : o.status === "awaiting_payment" ? (c?.demo ? "ซ้อมจ่าย" : "ชำระคนนี้") : o.status === "draft_submitted" ? "ตรวจร่าง" : o.status === "posted" ? "ยืนยันโพสต์" : "เปิดห้องงาน"}
          </ButtonLink>
        ) : (
          <>
            {m.status === "applied" && campaign.status !== "completed" && !campaign.jobRemoved && (
              <Button variant="line" size="sm" onClick={() => onAction("hire", m)}>
                จ้างคนนี้
              </Button>
            )}
            <Button variant="quiet" size="sm" className={quietFirst} onClick={() => onAction("remove", m)}>
              เอาออก
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

/** a labelled cell: the label sits at its left on a phone, above it on a tablet, in the head of the table on a wide screen */
function Cell({ label, empty, children }: { label: string; empty?: boolean; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 @max-2xl:grid @max-2xl:grid-cols-[6.5rem_minmax(0,1fr)] @max-2xl:items-start @max-2xl:gap-x-3", empty && "@max-2xl:hidden")}>
      <p className="text-sm text-ink-2 @max-2xl:pt-0.5 @2xl:mb-1 @5xl:hidden">{label}</p>
      <div className="min-w-0">{empty ? <span className="text-sm text-ink-2">-</span> : children}</div>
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
    <button type="button" onClick={() => void copy()} aria-label={`คัดลอก${what} ${text}`} className="-my-2 inline-flex min-h-11 max-w-full items-center gap-1.5 text-left font-medium hover:text-sky-deep @5xl:my-0 @5xl:min-h-7">
      <span className="tnum min-w-0 break-all">{state === "failed" ? "คัดลอกไม่ได้ กดค้างที่ข้อความแทน" : text}</span>
      {state === "done" ? <Check size={14} className="shrink-0 text-good" aria-label="คัดลอกแล้ว" /> : <Copy size={14} className="shrink-0 text-ink-2" aria-hidden />}
    </button>
  );
}
