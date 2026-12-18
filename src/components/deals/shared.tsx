"use client";

/** Small pieces the order room, the job pages and the deal links share. */
import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { api, needsPlan, outOfCredits } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { CreatorProfile, JobPost, Order, OrderAction, PageInfo, ScriptComplianceFlag } from "@/lib/api/types";
import { AD_RIGHTS_DAYS, SOURCE_REMOVED } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { hasBrief, readBrief } from "@/lib/market/brief";
import { CHAT_PAGE } from "@/lib/market/chat";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Card";
import { Dash } from "@/components/ui/Marks";
import { Chips } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";

/** the brief behind an order, from its job post or its campaign */
export interface RoomBrief {
  title: string;
  body: string;
  goal: string;
  evergreen: boolean;
  threeHooks: boolean;
  details: Record<string, unknown>;
}

/** GET /v1/market/orders/:id, and what every order action answers with */
export interface RoomData {
  /** with its newest messages only, see `roomPath` */
  order: Order;
  messagesPage?: PageInfo;
  party: "buyer" | "creator" | null;
  /** a sample creator: the buyer presses both sides' buttons to see how an order runs */
  actingAsDemoCreator: boolean;
  /** no money is taken for this order (sample creator, or the server is in test mode) */
  freePay: boolean;
  /** what the buyer pays, baht */
  payable: number;
  /** what the creator receives, baht */
  creatorNet: number;
  creator?: CreatorProfile;
  brief?: RoomBrief;
  contact?: { handle: string; note: string; line?: string; phone?: string; email?: string };
}

/** an order's own address, or something under it, asked to answer with the newest messages instead of all of them */
export const roomPath = (orderId: string, under = "") => `/v1/market/orders/${encodeURIComponent(orderId)}${under}?messages=${CHAT_PAGE}`;

/** runs one order action; the error stays next to the button that caused it */
export function useOrderAction(orderId: string, onChange: (d: RoomData) => void) {
  const [busy, setBusy] = useState<OrderAction | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const act = async (action: OrderAction, body: Record<string, unknown> = {}): Promise<RoomData | null> => {
    setBusy(action);
    setErr(null);
    try {
      const d = await api<RoomData>(roomPath(orderId, "/actions"), { body: { action, ...body } });
      onChange(d);
      return d;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, err, setErr, act };
}

/**
 * The creator owes a TikTok ad code only when the clip is posted on their own channel. An ad-only
 * clip is run from the file itself, so its ad rights need no code.
 */
export const needsSpark = (o: Pick<Order, "sparkAdsDays" | "needsPost">) => !!o.sparkAdsDays && o.needsPost !== false;

/* ---------------- words ---------------- */

/** a tip that sends people to the chat, left out when one side blocked the other and the chat is closed */
export const chatTip = (o: Pick<Order, "chatClosed">, tip: string) => (o.chatClosed ? "" : ` ${tip}`);

/** blocked, or its service or job post taken down, before any money moved: it can only be cancelled */
export const isStuck = (o: Pick<Order, "chatClosed" | "sourceRemoved" | "status">) => (!!o.chatClosed || !!o.sourceRemoved) && o.status === "awaiting_payment";
/** what the lists say about it instead of "pay" or "wait for the money" */
export const stuckText = (o: Pick<Order, "sourceRemoved" | "serviceId">) => (o.sourceRemoved ? SOURCE_REMOVED[o.serviceId ? "service" : "job"] : "ไปต่อไม่ได้เพราะแชตปิดอยู่ ยกเลิกออเดอร์นี้ได้");

/** ad rights in plain words */
export const adRights = (days: number | undefined) => (!days ? "ไม่รวมสิทธิ์ยิงแอด" : days === 365 ? "ยิงแอดได้ 1 ปี" : `ยิงแอดได้ ${days} วัน`);

export const EVERGREEN_LABEL = "คลิปใช้ได้นาน";
export const EVERGREEN_SUB = "ไม่พูดวันที่หรือโปรที่มีวันหมด คลิปจะไม่ตกรุ่น";
export const THREE_HOOKS_LABEL = "ขอช่วงเปิดคลิป 3 แบบ";
export const THREE_HOOKS_SUB = "เนื้อคลิปเดียวกัน เปิดต่างกัน 3 แบบ เอาไปลองยิงแอดดูว่าแบบไหนคนดูต่อ";

const AD_OPTIONS = AD_RIGHTS_DAYS.map((d) => [String(d), d === 0 ? "ไม่ยิงแอด" : d === 365 ? "1 ปี" : `${d} วัน`] as const);

/** how long the brand may run the clip as an ad */
export function AdRightsPicker({ value, onChange, hint }: { value: number; onChange: (days: number) => void; hint?: ReactNode }) {
  return (
    <div>
      <p className="text-sm font-medium">แบรนด์นำคลิปไปยิงแอดได้นานแค่ไหน</p>
      {hint && <p className="mt-0.5 text-sm text-ink-2">{hint}</p>}
      <div className="mt-1.5">
        <Chips options={AD_OPTIONS} value={[String(value)]} onChange={(v) => onChange(Number(v[0] ?? 0))} single label="ระยะเวลาที่ยิงแอดได้" />
      </div>
    </div>
  );
}

/** someone paid to be shown first: always said, wherever it changes the order of a list */
export function Promoted({ className }: { className?: string }) {
  return <Tag className={className}>โปรโมต</Tag>;
}

/** days from posting to the due date that make a job urgent */
export const RUSH_DAYS = 2;

/** the brand asked for the work within 48 hours of posting */
export function Rush({ job }: { job: Pick<JobPost, "due" | "createdAt" | "status"> }) {
  const posted = new Date(job.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  if (job.status !== "open" || (Date.parse(job.due) - Date.parse(posted)) / 864e5 > RUSH_DAYS) return null;
  return <Tag tone="warn">งานด่วน</Tag>;
}

/* ---------------- buttons and windows ---------------- */

export function CopyButton({ text, label = "คัดลอก", variant = "line", className }: { text: string; label?: string; variant?: "line" | "ink"; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 2200);
    return () => clearTimeout(t);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
  };
  return (
    <Button variant={variant} size="sm" className={className} onClick={() => void copy()}>
      {state === "done" ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      <span role="status">{state === "done" ? "คัดลอกแล้ว" : state === "failed" ? "คัดลอกไม่ได้ ลากเลือกแทน" : label}</span>
    </Button>
  );
}

/** asks before a step that cannot be taken back */
export function Confirm({
  title,
  children,
  yes,
  danger,
  busy,
  error,
  onYes,
  onClose,
}: {
  title: string;
  children: ReactNode;
  yes: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังก่อน
          </Button>
          <Button variant={danger ? "delete" : "ink"} onClick={onYes} disabled={busy}>
            {busy ? "กำลังบันทึก…" : yes}
          </Button>
        </>
      }
    >
      <div className="text-base text-n-700">{children}</div>
      <Problem className="mt-4">{error}</Problem>
    </Modal>
  );
}

/** why an AI helper stopped, with the way out when it is about credits or the plan */
export function AiProblem({ error, className }: { error: unknown; className?: string }) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  const refreshCredits = useSession((s) => s.refreshCredits);
  if (!error) return null;
  return (
    <div className={cn("grid grid-cols-1 justify-items-start gap-2", className)}>
      <Problem>{(error as Error).message || "AI ตอบกลับไม่สำเร็จ ลองใหม่อีกครั้ง"}</Problem>
      {outOfCredits(error) && (
        <Button variant="line" size="sm" onClick={() => openCheckout({ kind: "credits", onSuccess: () => void refreshCredits() })}>
          เติมเครดิต
        </Button>
      )}
      {needsPlan(error) && (
        <ButtonLink href="/hub/plan" variant="line" size="sm">
          ดูแพ็กเกจ
        </ButtonLink>
      )}
    </div>
  );
}

/* ---------------- the brief ---------------- */

/** the structured part of a brief, as a list of facts; nothing when the brand only wrote prose */
export function BriefFacts({ details, evergreen, threeHooks, className }: { details: Record<string, unknown> | undefined; evergreen?: boolean; threeHooks?: boolean; className?: string }) {
  const b = readBrief(details);
  if (!hasBrief(b) && !evergreen && !threeHooks) return null;
  const rows: [string, ReactNode][] = [];
  if (b.product) rows.push(["สินค้า", b.product]);
  if (b.sellingPoints.length) rows.push(["ต้องพูดถึง", <Lines key="s" items={b.sellingPoints} />]);
  if (b.mustShow) rows.push(["ต้องเห็นในคลิป", b.mustShow]);
  if (b.bannedClaims.length) rows.push(["ห้ามพูดหรือเขียน", <Lines key="b" items={b.bannedClaims} strong />]);
  if (b.lengthSec) rows.push(["ความยาว", `ประมาณ ${b.lengthSec} วินาที`]);
  if (threeHooks) rows.push(["ช่วงเปิดคลิป", THREE_HOOKS_SUB]);
  if (evergreen) rows.push(["อายุคลิป", EVERGREEN_SUB]);
  if (b.extra) rows.push(["เพิ่มเติม", b.extra]);
  return (
    <dl className={cn("divide-y divide-line-2 text-base", className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-1 gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[140px_minmax(0,1fr)]">
          <dt className="text-sm text-ink-2 sm:pt-0.5">{k}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Lines({ items, strong }: { items: string[]; strong?: boolean }) {
  return (
    <ul className="space-y-1">
      {items.map((x, i) => (
        <li key={i} className={cn("flex gap-2", strong && "font-medium")}>
          <Dash /> <span className="min-w-0 break-words">{x}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Words that get health, beauty and food ads into trouble, checked while typing. The check is a
 * word list on the server (no AI, no credits), so a failed request simply shows nothing.
 */
export function ComplianceHints({ text, className }: { text: string; className?: string }) {
  const signedIn = useSession((s) => !!s.user);
  const [found, setFound] = useState<ScriptComplianceFlag[]>([]);
  const t = text.trim().slice(0, 4000);
  const on = signedIn && t.length >= 4;
  useEffect(() => {
    if (!on) return;
    const c = new AbortController();
    const timer = setTimeout(() => {
      api<{ flags: ScriptComplianceFlag[] }>("/v1/ai-tools/compliance", { body: { text: t }, signal: c.signal }).then(
        (r) => setFound(r.flags),
        () => undefined,
      );
    }, 700);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [t, on]);
  // a word the writer has already taken out should not stay on the list until the next answer
  const shown = on ? found.filter((f) => t.includes(f.phrase)) : [];
  if (!shown.length) return null;
  return (
    <div role="status" className={cn("rounded-2xl bg-warn-tint px-4 py-3 text-sm text-warn", className)}>
      <p className="font-semibold">คำเหล่านี้เสี่ยงผิดกฎโฆษณา</p>
      <ul className="mt-1.5 space-y-1.5">
        {shown.map((f) => (
          <li key={f.phrase}>
            <b className="font-semibold">“{f.phrase}”</b> {f.reason}
            {f.safeAlternative && <> ลองใช้: {f.safeAlternative}</>}
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs">เช็กจากรายการคำที่พบบ่อย ไม่ใช่การรับรองจาก อย.</p>
    </div>
  );
}
