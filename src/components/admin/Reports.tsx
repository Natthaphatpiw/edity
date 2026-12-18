"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { AdminReport, AdminReports, ReportOutcome } from "@/lib/api/types";
import { REPORT_NOTE_MAX, REPORT_OUTCOMES, REPORT_REASONS, REPORT_TARGETS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Card";
import { Options, Segmented } from "@/components/ui/Pick";
import { Empty, Field, areaClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { AdminPage } from "./AdminShell";
import { ErrorLine, Skeleton, StatusBadge, ago, dateTime, num } from "./ui";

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
        </p>
        {r.path ? (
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
            บันทึกผลการตรวจ
          </Button>
        ) : (
          <div className="mt-3 border-t border-line-2 pt-3">
            {r.outcome && <Tag tone={r.outcome === "action_taken" ? "bad" : "plain"}>{REPORT_OUTCOMES[r.outcome]}</Tag>}
            {r.resolveNote && <p className="mt-1.5 whitespace-pre-line break-words">{r.resolveNote}</p>}
            <p className="tnum mt-1 text-ink-2">
              {r.resolvedAt && dateTime(r.resolvedAt)} โดย {r.resolvedBy ?? "บัญชีที่ถูกลบ"}
            </p>
          </div>
        )}
      </div>
    </li>
  );
}

function Answer({ r, onClose, onDone }: { r: AdminReport; onClose: () => void; onDone: () => void }) {
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/v1/admin/reports/${r.id}/resolve`, { body: { outcome, note: note.trim() || undefined } });
      onDone();
    } catch (e) {
      setErr(`บันทึกไม่สำเร็จ ${(e as Error).message}`);
      setBusy(false);
    }
  };
  return (
    <Modal
      title="บันทึกผลการตรวจ"
      sub={<span className="line-clamp-2 break-words">{r.content.title}</span>}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังก่อน
          </Button>
          <Button onClick={() => void save()} disabled={busy || !outcome}>
            {busy ? "กำลังบันทึก…" : "บันทึกผล"}
          </Button>
        </>
      }
    >
      <Options
        label="ผลการตรวจ"
        value={outcome}
        onChange={setOutcome}
        options={[
          { key: "action_taken", title: REPORT_OUTCOMES.action_taken, text: "คุณจัดการบัญชีหรือเนื้อหานี้แล้ว" },
          { key: "no_action", title: REPORT_OUTCOMES.no_action, text: "ไม่ต้องทำอะไรกับบัญชีหรือเนื้อหานี้" },
        ]}
      />
      <Field label="ทำอะไรไป หรือตัดสินเพราะอะไร" optional className="mt-4">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={REPORT_NOTE_MAX} disabled={busy} className={areaClass} />
      </Field>
      <p className="mt-3 text-sm text-ink-2">
        หน้านี้เก็บผลการตรวจไว้อย่างเดียว ไม่ได้ลบเนื้อหาหรือพักบัญชีให้
        {r.reported && (
          <>
            {" "}
            <Link href={`/admin/users/${r.reported.id}`} target="_blank" className="text-sky-deep hover:text-ink hover:underline">
              เปิดหน้าบัญชีของ {r.reported.name}
            </Link>
          </>
        )}
      </p>
      <Problem className="mt-4">{err}</Problem>
    </Modal>
  );
}
