"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { AdminReport, AdminReportChat, AdminReports, RemovableTarget, ReportOutcome } from "@/lib/api/types";
import { REPORT_NOTE_MAX, REPORT_OUTCOMES, REPORT_REASONS, REPORT_TARGETS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Card";
import { Options, Segmented } from "@/components/ui/Pick";
import { Empty, Field, areaClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { AdminPage } from "./AdminShell";
import { ChatLines } from "./ChatLines";
import { ErrorLine, StatusBadge, ago, dateTime, num } from "./ui";
import { Skeleton } from "@/components/ui/Skeleton";
import { Photos } from "@/components/ui/Photos";

const PAGE = 30;
type Which = "open" | "resolved";
const link = "-my-3 inline-flex min-h-11 max-w-full items-center break-words font-medium text-ink underline decoration-n-300 underline-offset-4";

/** what people reported: the oldest open one first, and what was decided about the rest */
export function Reports() {
  const [which, setWhich] = useState<Which>("open");
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useApi<AdminReports>(`/v1/admin/reports?status=${which}&limit=${PAGE}&offset=${offset}`);
  const [answering, setAnswering] = useState<AdminReport | null>(null);
  // the other list is on its way: do not show this one under its name
  const shown = data && data.items.every((r) => r.status === which) && !(loading && data.items.length === 0) ? data : null;

  return (
    <AdminPage
      title="รายงานจากผู้ใช้"
      sub="เรื่องที่มีคนแจ้งเข้ามา เรื่องที่รอนานที่สุดอยู่บนสุด"
      action={
        <Segmented
          label="แสดงรายงาน"
          value={which}
          onChange={(v) => {
            setWhich(v);
            setOffset(0);
          }}
          options={[
            ["open", data ? `รอตรวจ ${num(data.open)}` : "รอตรวจ"],
            ["resolved", "ตรวจแล้ว"],
          ]}
        />
      }
    >
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!shown ? (
        !error && <Skeleton className="h-[360px]" />
      ) : shown.items.length === 0 ? (
        <Empty icon="megaphone" title={which === "open" ? "ไม่มีรายงานที่รอตรวจ" : "ยังไม่มีรายงานที่ตรวจแล้ว"}>
          {which === "open" ? "เมื่อมีคนรายงานผู้ใช้ ข้อความ ประกาศงาน บริการ หรือรีวิว เรื่องจะมาอยู่ที่นี่" : "เรื่องที่ตอบแล้วจะย้ายมาที่นี่ พร้อมผลการตรวจ"}
        </Empty>
      ) : (
        <ul className={cn("card divide-y divide-line-2 !py-1.5", loading && "opacity-60")}>
          {shown.items.map((r) => (
            <Line key={r.id} r={r} onAnswer={() => setAnswering(r)} />
          ))}
        </ul>
      )}
      {shown && shown.total > PAGE && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-ink-2">
          <span className="tnum">
            {num(offset + 1)} ถึง {num(Math.min(offset + PAGE, shown.total))} จาก {num(shown.total)} เรื่อง
          </span>
          <span className="flex gap-2">
            <Button variant="line" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
              ก่อนหน้า
            </Button>
            <Button variant="line" size="sm" disabled={offset + PAGE >= shown.total} onClick={() => setOffset(offset + PAGE)}>
              ถัดไป
            </Button>
          </span>
        </div>
      )}
      {answering && (
        <Answer
          r={answering}
          onChanged={(r) => {
            setAnswering(r);
            // other reports about the same thing change with it
            reload();
          }}
          onClose={() => setAnswering(null)}
          onDone={() => {
            setAnswering(null);
            // the last one of a page leaves that page empty
            if (shown?.items.length === 1 && offset > 0) setOffset(Math.max(0, offset - PAGE));
            else reload();
          }}
        />
      )}
    </AdminPage>
  );
}

/** one report: what it is about at the left, the people and the decision at the right */
function Line({ r, onAnswer }: { r: AdminReport; onAnswer: () => void }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 py-4 @3xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Tag>{REPORT_TARGETS[r.target]}</Tag>
          <b className="text-base font-semibold">{REPORT_REASONS[r.reason]}</b>
          <span className="tnum text-sm text-ink-2">
            {dateTime(r.at)} ({ago(r.at)})
          </span>
          {r.state && r.state !== "shown" && <Tag tone={r.state === "removed" ? "bad" : "plain"}>{STATE[r.state]}</Tag>}
        </p>
        {r.path && (r.target === "user" || r.state === "shown") ? (
          <Link href={r.path} target="_blank" className={cn(link, "mt-1.5 text-[0.9375rem]")}>
            {r.content.title}
          </Link>
        ) : (
          <p className="mt-1.5 break-words text-[0.9375rem] font-medium">{r.content.title}</p>
        )}
        {r.content.text && (
          <blockquote tabIndex={0} aria-label="สิ่งที่ถูกรายงาน" className="mt-1.5 max-h-44 max-w-[74ch] overflow-y-auto whitespace-pre-line break-words rounded-2xl bg-n-100 px-4 py-2.5 text-sm">
            {r.content.text}
          </blockquote>
        )}
        {r.note && (
          <p className="mt-2 max-w-[74ch] whitespace-pre-line break-words text-sm">
            <span className="text-ink-2">ผู้แจ้งเล่าว่า</span> {r.note}
          </p>
        )}
      </div>
      <div className="min-w-0 text-sm">
        <dl className="grid gap-x-6 gap-y-2 @lg:grid-cols-3 @3xl:grid-cols-1">
          <div>
            <dt className="text-xs text-ink-2">ผู้ถูกรายงาน</dt>
            <dd>
              {r.reported ? (
                <>
                  <Link href={`/admin/users/${r.reported.id}`} className={link}>
                    {r.reported.name}
                  </Link>
                  <span className="flex flex-wrap items-center gap-2">
                    {r.reported.status !== "standard" && <StatusBadge status={r.reported.status} />}
                    <span className={cn("tnum", r.aboutCount > 1 ? "font-medium text-bad" : "text-ink-2")}>{r.aboutCount > 1 ? `ถูกรายงานมาแล้ว ${num(r.aboutCount)} ครั้ง` : "ถูกรายงานครั้งแรก"}</span>
                  </span>
                </>
              ) : (
                <span className="text-ink-2">โปรไฟล์ตัวอย่าง หรือบัญชีที่ถูกลบ</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">ผู้แจ้ง</dt>
            <dd>
              {r.reporter ? (
                <Link href={`/admin/users/${r.reporter.id}`} className={link}>
                  {r.reporter.name}
                </Link>
              ) : (
                <span className="text-ink-2">บัญชีที่ถูกลบ</span>
              )}
            </dd>
          </div>
          {r.orderId && (
            <div>
              <dt className="text-xs text-ink-2">แชตของออเดอร์</dt>
              <dd className="break-all">{r.orderId}</dd>
            </div>
          )}
        </dl>
        {r.status === "open" ? (
          <Button variant="line" size="sm" className="mt-3" onClick={onAnswer}>
            ตรวจรายงาน
          </Button>
        ) : (
          <div className="mt-3 border-t border-line-2 pt-3">
            {r.outcome && <Tag tone={r.outcome === "action_taken" ? "bad" : "plain"}>{REPORT_OUTCOMES[r.outcome]}</Tag>}
            {r.resolveNote && <p className="mt-1.5 whitespace-pre-line break-words">{r.resolveNote}</p>}
            <p className="tnum mt-1 text-ink-2">
              {r.resolvedAt && dateTime(r.resolvedAt)} โดย {r.resolvedBy ?? "บัญชีที่ถูกลบ"}
            </p>
            {r.target !== "user" && r.state !== "gone" && (
              <Button variant="line" size="sm" className="mt-3" onClick={onAnswer}>
                จัดการ{SHORT[r.target]}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** what taking each kind of thing down does, said before it is done */
const TAKES_DOWN: Record<RemovableTarget, string> = {
  message: "อีกฝ่ายจะไม่เห็นข้อความนี้แล้ว คนส่งยังเห็น พร้อมบอกว่าทีม Edity นำออก",
  job: "คนอื่นจะไม่เห็นประกาศนี้ และจ้างใครจากประกาศนี้ไม่ได้ ออเดอร์ที่จ่ายเงินแล้วทำต่อได้ ที่ยังไม่จ่ายทำได้แค่ยกเลิก เจ้าของยังเห็น พร้อมบอกว่าทีม Edity นำออก",
  service: "คนอื่นจะไม่เห็นบริการนี้ และสั่งซื้อไม่ได้ ออเดอร์ที่จ่ายเงินแล้วทำต่อได้ ที่ยังไม่จ่ายทำได้แค่ยกเลิก เจ้าของยังเห็น พร้อมบอกว่าทีม Edity นำออก",
  review: "คนอื่นจะไม่เห็นรีวิวนี้ และคะแนนจะไม่ถูกนับ คนเขียนยังเห็น พร้อมบอกว่าทีม Edity นำออก",
  template: "คนอื่นจะไม่เห็นเทมเพลตนี้ คนที่ใช้เครดิตเปิดไว้แล้วยังใช้ต่อได้ เจ้าของยังเห็น พร้อมบอกว่าทีม Edity นำออก",
  style_pack: "คนอื่นจะไม่เห็น Style Pack นี้ และซื้อไม่ได้ คนที่มีอยู่แล้วใช้ต่อได้ เจ้าของยังเห็น พร้อมบอกว่าทีม Edity นำออก",
};
/** in a button or a question, where "ข้อความในแชต" is too long */
const SHORT: Record<RemovableTarget, string> = { message: "ข้อความ", job: "ประกาศ", service: "บริการ", review: "รีวิว", template: "เทมเพลต", style_pack: "Style Pack" };
const STATE = { shown: "ยังแสดงอยู่", removed: "นำออกแล้ว", gone: "เจ้าของลบไปแล้ว" } as const;

/** one report up close: the reported thing and what to do with it, then the decision, while the report is open */
export function Answer({ r, onChanged, onClose, onDone }: { r: AdminReport; /** the thing was taken down or put back */ onChanged: (r: AdminReport) => void; onClose: () => void; onDone: () => void }) {
  const open = r.status === "open";
  const [outcome, setOutcome] = useState<ReportOutcome | null>(r.state === "removed" ? "action_taken" : null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"save" | "content" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy("save");
    setErr(null);
    try {
      await api(`/v1/admin/reports/${r.id}/resolve`, { body: { outcome, note: note.trim() || undefined } });
      onDone();
    } catch (e) {
      setErr(`บันทึกไม่สำเร็จ ${(e as Error).message}`);
      setBusy(null);
    }
  };
  return (
    <Modal
      title={open || r.target === "user" ? "ตรวจรายงาน" : `จัดการ${SHORT[r.target]}`}
      sub={<span className="line-clamp-2 break-words">{r.content.title}</span>}
      onClose={onClose}
      busy={!!busy}
      footer={
        open ? (
          <>
            <Button variant="quiet" onClick={onClose} disabled={!!busy}>
              ยังก่อน
            </Button>
            <Button onClick={() => void save()} busy={busy === "save"} disabled={!!busy || !outcome}>
              บันทึกผล
            </Button>
          </>
        ) : undefined
      }
    >
      {r.target !== "user" && (
        <Content
          r={r}
          what={r.target}
          busy={!!busy}
          setBusy={(on) => setBusy(on ? "content" : null)}
          onChanged={(now) => {
            setOutcome(now.state === "removed" ? "action_taken" : null);
            onChanged(now);
          }}
        />
      )}
      {open && (
        <>
          {r.target !== "user" && <h3 className="mb-2 mt-6 text-base font-semibold">ผลการตรวจ</h3>}
          <Options
            label="ผลการตรวจ"
            value={outcome}
            onChange={setOutcome}
            options={[
              { key: "action_taken", title: REPORT_OUTCOMES.action_taken, text: r.target === "user" ? "คุณจัดการบัญชีนี้แล้ว" : "คุณนำเนื้อหาออก หรือจัดการบัญชีแล้ว" },
              { key: "no_action", title: REPORT_OUTCOMES.no_action, text: r.target === "user" ? "ไม่ต้องทำอะไรกับบัญชีนี้" : "ไม่ต้องทำอะไรกับบัญชีหรือเนื้อหานี้" },
            ]}
          />
          <Field label="ทำอะไรไป หรือตัดสินเพราะอะไร" optional className="mt-4">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={REPORT_NOTE_MAX} disabled={!!busy} className={areaClass} />
          </Field>
        </>
      )}
      {r.reported && (
        <p className="mt-3 text-sm text-ink-2">
          {open ? "การบันทึกผลไม่ได้พักบัญชีให้ " : "ถ้าต้องพักบัญชี "}
          <Link href={`/admin/users/${r.reported.id}`} target="_blank" className="text-sky-deep hover:text-ink hover:underline">
            เปิดหน้าบัญชีของ {r.reported.name}
          </Link>
        </p>
      )}
      <Problem className="mt-4">{err}</Problem>
    </Modal>
  );
}

/** the reported thing: what it says, whether people can still see it, and the buttons that change that */
function Content({ r, what, busy, setBusy, onChanged }: { r: AdminReport; what: RemovableTarget; busy: boolean; setBusy: (on: boolean) => void; onChanged: (r: AdminReport) => void }) {
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);
  const name = SHORT[what];
  const state = r.state ?? "gone";
  const act = async (verb: "takedown" | "restore") => {
    setBusy(true);
    setErr(null);
    try {
      const { report } = await api<{ report: AdminReport }>(`/v1/admin/reports/${r.id}/${verb}`, { method: "POST" });
      setAsking(false);
      onChanged(report);
      // the button that was pressed is gone: stay beside the new state
      box.current?.focus();
    } catch (e) {
      setErr(`${verb === "takedown" ? "นำออก" : "เอากลับมาแสดง"}ไม่สำเร็จ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section ref={box} tabIndex={-1} aria-label={`${name}ที่ถูกรายงาน`} className="outline-none">
      {r.content.text && <blockquote className="max-h-44 overflow-y-auto whitespace-pre-line break-words rounded-2xl bg-n-100 px-4 py-2.5 text-sm">{r.content.text}</blockquote>}
      <Photos urls={r.content.images ?? []} of={r.content.title || name} className="mt-3 max-w-sm" />
      {asking ? (
        <div role="group" aria-label={`ยืนยันการนำ${name}ออก`} className="mt-3 rounded-2xl bg-bad-tint px-4 py-4">
          <p className="font-medium">นำ{name}นี้ออก?</p>
          <p className="mt-1 text-sm text-n-700">{TAKES_DOWN[what]}</p>
          <p className="mt-1 text-sm text-n-700">เอากลับมาแสดงทีหลังได้</p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="quiet" size="sm" autoFocus disabled={busy} onClick={() => setAsking(false)}>
              ยังไม่นำออก
            </Button>
            <Button variant="delete" size="sm" busy={busy} onClick={() => void act("takedown")}>
              {`นำ${name}ออก`}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm" aria-live="polite">
            <Tag tone={state === "removed" ? "bad" : "plain"}>{STATE[state]}</Tag>
            {r.removedAt && <span className="tnum ml-2 text-ink-2">{dateTime(r.removedAt)}</span>}
          </p>
          {state === "shown" && (
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => {
                setErr(null);
                setAsking(true);
              }}
            >
              นำ{name}ออก
            </Button>
          )}
          {state === "removed" && (
            <Button variant="line" size="sm" busy={busy} onClick={() => void act("restore")}>
              เอากลับมาแสดง
            </Button>
          )}
        </div>
      )}
      <Problem className="mt-3">{err}</Problem>
      {what === "message" && state !== "gone" && <ChatAround r={r} />}
    </section>
  );
}

/** the messages around a reported one. Read only when asked for, because each look is logged */
function ChatAround({ r }: { r: AdminReport }) {
  const [chat, setChat] = useState<AdminReportChat | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const show = async () => {
    setBusy(true);
    setErr(null);
    try {
      setChat(await api<AdminReportChat>(`/v1/admin/reports/${r.id}/chat`));
    } catch (e) {
      setErr(`เปิดแชตไม่สำเร็จ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  if (!chat)
    return (
      <div className="mt-4 border-t border-line-2 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 basis-56 text-sm text-ink-2">อ่านข้อความก่อนและหลังข้อความนี้ได้ ทุกครั้งที่เปิดดูจะเก็บไว้ในบันทึกการแก้ไข</p>
          <Button variant="line" size="sm" busy={busy} onClick={() => void show()}>
            ดูแชตรอบข้อความนี้
          </Button>
        </div>
        <Problem className="mt-3">{err}</Problem>
      </div>
    );
  return <ChatPart chat={chat} removedAt={r.removedAt} />;
}

/** `removedAt`: of the reported message as it is now, which may be after the chat was read */
export function ChatPart({ chat, removedAt }: { chat: AdminReportChat; removedAt?: string }) {
  const messages = chat.messages.map((m) => (m.id === chat.messageId ? { ...m, removedAt } : m));
  return (
    <div className="mt-4 border-t border-line-2 pt-4">
      <h3 className="text-base font-semibold">แชตรอบข้อความนี้</h3>
      <p className="mt-0.5 break-words text-sm text-ink-2">
        {chat.title} ผู้จ้าง {chat.buyerName} ครีเอเตอร์ {chat.creatorName} ดูอย่างเดียว
      </p>
      {chat.earlier > 0 && <p className="tnum mt-3 text-sm text-ink-2">ก่อนหน้านี้มีอีก {num(chat.earlier)} ข้อความ</p>}
      <ChatLines messages={messages} reported={chat.messageId} className="mt-3" />
      {chat.later > 0 && <p className="tnum mt-3 text-sm text-ink-2">หลังจากนี้มีอีก {num(chat.later)} ข้อความ</p>}
    </div>
  );
}
