"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { AdminCreditChange, AdminSettings, AdminUserDetail, AdminUserPatch, AdminUserRow, CreditPack, PlanId, PlanInfo, UserStatus } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { AdminPage } from "./AdminShell";
import {
  ErrorLine,
  Panel,
  PlanBadge,
  STATUS_LABEL,
  ShareBar,
  Skeleton,
  Stat,
  StatusBadge,
  TIER_LABEL,
  ago,
  baht,
  bytes,
  compact,
  dateTime,
  describeAction,
  kindLabel,
  num,
  thb,
  usd,
} from "./ui";

const STATUS_HELP: Record<UserStatus, string> = {
  standard: "ใช้ AI แล้วหักเครดิตตามต้นทุนจริง",
  trial: "ใช้ AI ได้โดยไม่หักเครดิต ต้นทุนยังถูกบันทึกไว้",
  suspended: "ใช้ AI ไม่ได้ ส่วนอื่นของเว็บยังใช้ได้ตามปกติ",
};

export function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload, setData } = useApi<AdminUserDetail>(id ? `/v1/admin/users/${encodeURIComponent(id)}?days=30` : null);
  const { data: settings } = useApi<AdminSettings>("/v1/admin/settings");
  const rate = settings?.usdThb ?? 34;

  const back = (
    <Link href="/admin/users" className="inline-flex min-h-10 items-center gap-1.5 text-[14px] font-medium text-ink-2 hover:text-ink">
      <ArrowLeft size={15} />
      ผู้ใช้ทั้งหมด
    </Link>
  );

  if (!data)
    return (
      <AdminPage title="บัญชีผู้ใช้" action={back}>
        {error ? <ErrorLine error={error} onRetry={reload} /> : <Skeleton className="h-[480px]" />}
      </AdminPage>
    );

  const u = data.user;
  // a change answers with the updated account; the history under it needs a fresh read
  const changed = (user: AdminUserRow) => {
    setData({ ...data, user });
    reload();
  };
  const totalUsd = data.byKind.reduce((s, k) => s + k.costUsd, 0);

  return (
    <AdminPage
      title={u.name}
      sub={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{u.email}</span>
          <span aria-hidden>·</span>
          <span>{u.role === "brand" ? "นายจ้าง" : "ครีเอเตอร์"}</span>
          <span aria-hidden>·</span>
          <span>สมัครเมื่อ {dateTime(u.createdAt)}</span>
          {!u.emailVerified && <span className="text-bad">· ยังไม่ยืนยันอีเมล</span>}
          {u.isAdmin && <span className="rounded-full bg-n-100 px-2 py-0.5 text-[12px]">ผู้ดูแลระบบ</span>}
        </span>
      }
      action={back}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="เครดิตคงเหลือ" value={num(u.credits)} sub={<StatusBadge status={u.status} />} />
        <Stat label="ต้นทุน AI 30 วัน" value={thb(u.costUsd, rate)} sub={`${usd(u.costUsd)} · ${num(u.runs)} งาน`} />
        <Stat label="ต้นทุน AI ทั้งหมด" value={thb(u.costAllUsd, rate)} sub={u.paidThb ? `จ่ายมาแล้ว ${baht(u.paidThb)}` : usd(u.costAllUsd)} />
        <Stat
          label="แพ็กเกจ"
          value={<PlanBadge plan={u.plan} />}
          sub={u.plan === "pro" ? (u.planUntil ? `ถึง ${dateTime(u.planUntil)}` : "ไม่มีวันหมดอายุ") : `ใช้งานล่าสุด ${ago(u.lastSeen)}`}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <CreditForm user={u} onDone={changed} packs={settings?.pricing?.packs ?? []} />
        <StatusForm user={u} onDone={changed} />
        <PlanForm user={u} onDone={changed} pro={settings?.plans.find((p) => p.id === "pro")} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="ต้นทุนแยกตามประเภทงาน" sub="ตั้งแต่สมัคร">
          {data.byKind.length === 0 ? (
            <p className="text-[14px] text-ink-2">บัญชีนี้ยังไม่เคยใช้ AI</p>
          ) : (
            <table className="w-full text-[14px]">
              <thead className="text-left text-[12.5px] text-ink-2">
                <tr>
                  <th className="pb-2 font-medium">งาน</th>
                  <th className="pb-2 text-right font-medium">ครั้ง</th>
                  <th className="w-[28%] pb-2 font-medium">
                    <span className="sr-only">สัดส่วน</span>
                  </th>
                  <th className="pb-2 text-right font-medium">ต้นทุน</th>
                </tr>
              </thead>
              <tbody>
                {data.byKind.map((k) => (
                  <tr key={k.kind} className="border-t border-line-2">
                    <td className="py-2 pr-2">{kindLabel(k.kind)}</td>
                    <td className="tnum py-2 text-right">{num(k.calls)}</td>
                    <td className="px-3 py-2">
                      <ShareBar value={k.costUsd} max={data.byKind[0].costUsd} label={`${Math.round((k.costUsd / (totalUsd || 1)) * 100)}% ของต้นทุน`} />
                    </td>
                    <td className="tnum py-2 text-right font-semibold">{thb(k.costUsd, rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-4 text-[13px] text-ink-2">
            คลังวิดีโอ {num(data.storage.videos)} ไฟล์ · {bytes(data.storage.usedBytes)}
            {data.creatorId && (
              <>
                {" · "}
                <Link href={`/hire/creators/${data.creatorId}`} className="text-sky-deep hover:underline">
                  ดูโปรไฟล์ครีเอเตอร์
                </Link>
              </>
            )}
          </p>
        </Panel>
        <Panel title="สิ่งที่ผู้ดูแลเปลี่ยนในบัญชีนี้">
          {data.actions.length === 0 ? (
            <p className="text-[14px] text-ink-2">ยังไม่มีการเปลี่ยนแปลงจากผู้ดูแล</p>
          ) : (
            <ol className="grid gap-3">
              {data.actions.map((a) => (
                <li key={a.id} className="text-[14px]">
                  <p>{describeAction(a)}</p>
                  <p className="text-[12.5px] text-ink-2">
                    {dateTime(a.at)} · โดย {a.admin?.name ?? "บัญชีที่ถูกลบ"}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <Panel title="ประวัติเครดิตและการใช้ AI" sub="ทุกครั้งที่เรียกโมเดล พร้อมโทเคนและต้นทุนจริง (150 รายการล่าสุด)" className="mt-5">
        {data.ledger.length === 0 ? (
          <p className="text-[14px] text-ink-2">ยังไม่มีรายการ</p>
        ) : (
          <div className="max-h-[520px] overflow-auto rounded-[10px] border border-line-2">
            <table className="w-full min-w-[820px] text-[13.5px]">
              <thead className="sticky top-0 bg-n-50 text-left text-[12.5px] text-ink-2">
                <tr>
                  <th className="px-3 py-2 font-medium">เวลา</th>
                  <th className="px-3 py-2 font-medium">รายการ</th>
                  <th className="px-3 py-2 font-medium">โมเดล</th>
                  <th className="px-3 py-2 text-right font-medium">โทเคนเข้า / ออก</th>
                  <th className="px-3 py-2 text-right font-medium">ต้นทุน</th>
                  <th className="px-3 py-2 text-right font-medium">เครดิต</th>
                  <th className="px-3 py-2 text-right font-medium">คงเหลือ</th>
                </tr>
              </thead>
              <tbody>
                {data.ledger.map((l) => (
                  <tr key={l.id} className="border-t border-line-2 align-top">
                    <td className="tnum whitespace-nowrap px-3 py-2 text-ink-2">{dateTime(l.at)}</td>
                    <td className="px-3 py-2">
                      {kindLabel(l.kind)}
                      {l.free && <span className="ml-1.5 rounded-full bg-sky-tint px-1.5 py-0.5 text-[11.5px] text-sky-ink">ฟรี</span>}
                      {l.tier && (
                        <span className="block text-[12.5px] text-ink-2">
                          {TIER_LABEL[l.tier]}
                          {l.discountPct ? ` · ลดสมาชิก Pro ${l.discountPct}%` : ""}
                        </span>
                      )}
                      {l.note && <span className="block text-[12.5px] text-ink-2">{l.note}</span>}
                    </td>
                    <td className="px-3 py-2 font-mono text-[12.5px] text-ink-2">{l.model ?? "-"}</td>
                    <td className="tnum whitespace-nowrap px-3 py-2 text-right text-ink-2">
                      {l.inputTokens !== undefined ? `${compact(l.inputTokens)} / ${compact(l.outputTokens ?? 0)}` : "-"}
                    </td>
                    <td className="tnum whitespace-nowrap px-3 py-2 text-right">{l.costUsd !== undefined ? thb(l.costUsd, rate) : "-"}</td>
                    <td className={cn("tnum px-3 py-2 text-right font-semibold", l.charged > 0 && "text-good")}>
                      {l.charged > 0 ? `+${num(l.charged)}` : l.charged < 0 ? num(l.charged) : "0"}
                    </td>
                    <td className="tnum px-3 py-2 text-right text-ink-2">{num(l.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </AdminPage>
  );
}

type FormProps = { user: AdminUserRow; onDone: (u: AdminUserRow) => void };

function useSubmit(onDone: (u: AdminUserRow) => void) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const run = async (fn: () => Promise<{ user: AdminUserRow }>, done: string) => {
    setBusy(true);
    setErr(null);
    setOk(null);
    try {
      const r = await fn();
      onDone(r.user);
      setOk(done);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, ok, run, clear: () => (setErr(null), setOk(null)) };
}

function Feedback({ err, ok }: { err: string | null; ok: string | null }) {
  return (
    <p role="status" className={cn("min-h-5 text-[13.5px]", err ? "text-bad" : "text-good")}>
      {err ?? ok ?? ""}
    </p>
  );
}

const field = "h-11 w-full rounded-[10px] border border-line bg-white px-3 text-[15px] hover:border-n-400";

/** "", "299", "299.50" → baht, or null when it is not a number */
const parseBaht = (v: string) => {
  const n = v.trim() ? Number(v) : 0;
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? n : null;
};
const typedBaht = (v: string) => v.replace(/[^\d.]/g, "");

function CreditForm({ user, onDone, packs }: FormProps & { packs: CreditPack[] }) {
  const [mode, setMode] = useState<"add" | "take">("add");
  const [pack, setPack] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const s = useSubmit(onDone);
  const n = Math.floor(Number(amount));
  const money = parseBaht(paid);
  const valid = Number.isFinite(n) && n > 0 && n <= 1_000_000 && money !== null;
  const delta = mode === "add" ? n : -n;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (!confirming) return setConfirming(true);
    const body: AdminCreditChange = {
      amount: delta,
      note: note.trim() || undefined,
      ...(pack && mode === "add" ? { pack } : {}),
      ...(money ? { paidThb: mode === "add" ? money : -money } : {}),
    };
    void s
      .run(() => api<{ user: AdminUserRow }>(`/v1/admin/users/${user.id}/credits`, { body }), `${mode === "add" ? "เพิ่ม" : "หัก"} ${num(n)} เครดิตแล้ว`)
      .then(() => {
        setAmount("");
        setPaid("");
        setPack(null);
        setNote("");
        setConfirming(false);
      });
  };

  return (
    <Panel title="เพิ่มหรือหักเครดิต" sub={`ตอนนี้มี ${num(user.credits)} เครดิต`}>
      <form onSubmit={submit} className="grid gap-3">
        <div role="radiogroup" aria-label="เพิ่มหรือหัก" className="grid grid-cols-2 rounded-full border border-line p-1">
          {(
            [
              ["add", "เพิ่มเครดิต"],
              ["take", "หักเครดิต"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={mode === k}
              onClick={() => (setMode(k), setPack(null), setConfirming(false), s.clear())}
              className={cn("min-h-9 rounded-full text-[14px] font-medium", mode === k ? "bg-ink text-white" : "text-ink-2 hover:bg-n-100")}
            >
              {l}
            </button>
          ))}
        </div>
        {mode === "add" && packs.length > 0 && (
          <div role="group" aria-label="แพ็กเครดิต" className="grid grid-cols-2 gap-2">
            {packs.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={pack === p.id}
                onClick={() => {
                  const on = pack !== p.id;
                  setPack(on ? p.id : null);
                  setAmount(on ? String(p.credits) : "");
                  setPaid(on ? String(p.priceThb) : "");
                  setConfirming(false);
                  s.clear();
                }}
                className={cn("rounded-[12px] border px-3 py-2 text-left transition-colors", pack === p.id ? "border-ink bg-n-50" : "border-line hover:border-n-400")}
              >
                <span className="block text-[14px] font-medium">
                  {p.name} <span className="tnum">{baht(p.priceThb)}</span>
                </span>
                <span className="tnum block text-[12.5px] text-ink-2">{num(p.credits)} เครดิต</span>
              </button>
            ))}
          </div>
        )}
        <label className="grid gap-1 text-[14px]">
          จำนวนเครดิต
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => (setAmount(e.target.value.replace(/[^\d]/g, "")), setPack(null), setConfirming(false), s.clear())}
            placeholder="เช่น 100"
            className={cn(field, "tnum")}
          />
        </label>
        <label className="grid gap-1 text-[14px]">
          {mode === "add" ? "รับเงินมา (บาท)" : "คืนเงินให้ผู้ใช้ (บาท)"}
          <input
            inputMode="decimal"
            value={paid}
            onChange={(e) => (setPaid(typedBaht(e.target.value)), setConfirming(false), s.clear())}
            placeholder={mode === "add" ? "เว้นว่างถ้าให้ฟรี" : "เว้นว่างถ้าไม่ได้คืนเงิน"}
            aria-invalid={money === null}
            className={cn(field, "tnum")}
          />
        </label>
        <label className="grid gap-1 text-[14px]">
          เหตุผล (ผู้ใช้เห็นในประวัติเครดิต)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={money ? "เว้นว่างได้ ระบบใส่แพ็กและจำนวนเงินให้" : "เช่น ชดเชยงานที่มีปัญหา"} className={field} />
        </label>
        {confirming && valid ? (
          <div className="rounded-[12px] bg-n-50 p-3 text-[14px]">
            <p>
              {mode === "add" ? "เพิ่ม" : "หัก"} <b className="tnum">{num(n)}</b> เครดิต ยอดใหม่จะเป็น <b className="tnum">{num(user.credits + delta)}</b> เครดิต
              {money ? (
                <>
                  {" "}
                  และบันทึก{mode === "add" ? "รับเงิน" : "คืนเงิน"} <b className="tnum">{baht(money)}</b>
                </>
              ) : mode === "add" ? (
                " โดยไม่มีการรับเงิน"
              ) : null}
            </p>
            <div className="mt-2 flex gap-2">
              <Button type="submit" size="sm" disabled={s.busy} variant={mode === "take" ? "danger" : "ink"}>
                {s.busy ? "กำลังบันทึก…" : "ยืนยัน"}
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setConfirming(false)}>
                ยกเลิก
              </Button>
            </div>
          </div>
        ) : (
          <Button type="submit" disabled={!valid}>
            {mode === "add" ? "เพิ่มเครดิต" : "หักเครดิต"}
          </Button>
        )}
        <Feedback err={s.err} ok={s.ok} />
      </form>
    </Panel>
  );
}

function StatusForm({ user, onDone }: FormProps) {
  const [pick, setPick] = useState<UserStatus>(user.status);
  const s = useSubmit(onDone);
  const dirty = pick !== user.status;
  return (
    <Panel title="สถานะการใช้ AI" sub="เปลี่ยนแล้วมีผลกับงานถัดไปทันที">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty) void s.run(() => api<{ user: AdminUserRow }>(`/v1/admin/users/${user.id}`, { method: "PATCH", body: { status: pick } satisfies AdminUserPatch }), `เปลี่ยนเป็น ${STATUS_LABEL[pick]} แล้ว`);
        }}
        className="grid gap-3"
      >
        <fieldset className="grid gap-2">
          <legend className="sr-only">สถานะ</legend>
          {(["standard", "trial", "suspended"] as UserStatus[]).map((k) => (
            <label
              key={k}
              className={cn(
                "flex cursor-pointer gap-3 rounded-[12px] border px-3 py-2.5 transition-colors",
                pick === k ? (k === "suspended" ? "border-bad/50 bg-bad-tint/60" : "border-ink bg-n-50") : "border-line hover:border-n-400",
              )}
            >
              <input type="radio" name="status" value={k} checked={pick === k} onChange={() => (setPick(k), s.clear())} className="mt-1 accent-[#0f1e2d]" />
              <span>
                <span className="block text-[14.5px] font-medium">
                  {STATUS_LABEL[k]}
                  {user.status === k && <span className="ml-2 text-[12.5px] font-normal text-ink-2">ตอนนี้</span>}
                </span>
                <span className="block text-[13px] text-ink-2">{STATUS_HELP[k]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Button type="submit" disabled={!dirty || s.busy} variant={pick === "suspended" && dirty ? "danger" : "ink"}>
          {s.busy ? "กำลังบันทึก…" : dirty ? `เปลี่ยนเป็น ${STATUS_LABEL[pick]}` : "บันทึกสถานะ"}
        </Button>
        <Feedback err={s.err} ok={s.ok} />
      </form>
    </Panel>
  );
}

/** when Pro would end if `days` were added now: after the current end date while it still runs */
const proUntil = (user: AdminUserRow, days: number) =>
  new Date(Math.max(Date.now(), user.plan === "pro" && user.planUntil ? Date.parse(user.planUntil) : 0) + days * 86_400_000).toISOString();

function PlanForm({ user, onDone, pro }: FormProps & { pro?: PlanInfo }) {
  const [plan, setPlan] = useState<PlanId>(user.plan);
  const [days, setDays] = useState("30");
  const [forever, setForever] = useState(false);
  const [paid, setPaid] = useState("");
  const s = useSubmit(onDone);
  const d = Math.floor(Number(days));
  const validDays = forever || (Number.isFinite(d) && d >= 1 && d <= 3650);
  const label = plan === "pro" ? (forever ? "ให้ Pro ไม่มีวันหมดอายุ" : `ให้ Pro ${num(d || 0)} วัน`) : "เปลี่ยนเป็นแพ็กเกจฟรี";
  const money = parseBaht(paid);
  const canSave = money !== null && (plan === "pro" ? validDays : user.plan !== "free");
  const running = user.plan === "pro" && !!user.planUntil;

  return (
    <Panel
      title="แพ็กเกจ"
      sub={user.plan === "pro" ? (user.planUntil ? `Pro ถึง ${dateTime(user.planUntil)}` : "Pro ไม่มีวันหมดอายุ") : "ตอนนี้ใช้แพ็กเกจฟรี"}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSave) return;
          const body: AdminUserPatch = {
            ...(plan === "pro" ? { plan, planDays: forever ? null : d } : { plan }),
            ...(money ? { paidThb: plan === "pro" ? money : -money } : {}),
          };
          void s.run(() => api<{ user: AdminUserRow }>(`/v1/admin/users/${user.id}`, { method: "PATCH", body }), "บันทึกแพ็กเกจแล้ว").then(() => setPaid(""));
        }}
        className="grid gap-3"
      >
        <div role="radiogroup" aria-label="แพ็กเกจ" className="grid grid-cols-2 rounded-full border border-line p-1">
          {(
            [
              ["free", "ฟรี"],
              ["pro", "Pro"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={plan === k}
              onClick={() => (setPlan(k), s.clear())}
              className={cn("min-h-9 rounded-full text-[14px] font-medium", plan === k ? "bg-ink text-white" : "text-ink-2 hover:bg-n-100")}
            >
              {l}
            </button>
          ))}
        </div>
        {plan === "pro" && (
          <>
            <label className="grid gap-1 text-[14px]">
              {running ? "เพิ่มวัน (ต่อจากวันหมดอายุเดิม)" : "จำนวนวัน (นับจากวันนี้)"}
              <input
                inputMode="numeric"
                value={days}
                disabled={forever}
                onChange={(e) => setDays(e.target.value.replace(/[^\d]/g, ""))}
                className={cn(field, "tnum disabled:opacity-50")}
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[30, 90, 365].map((v) => (
                <button key={v} type="button" disabled={forever} onClick={() => setDays(String(v))} className="min-h-9 rounded-full border border-line px-3 text-[13.5px] text-ink-2 hover:border-n-400 hover:text-ink disabled:opacity-40">
                  {v === 365 ? "1 ปี" : `${v} วัน`}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" checked={forever} onChange={(e) => setForever(e.target.checked)} className="h-4 w-4 accent-[#0f1e2d]" />
              ไม่มีวันหมดอายุ
            </label>
            {!forever && validDays && <p className="text-[13px] text-ink-2">Pro จะใช้ได้ถึง {dateTime(proUntil(user, d))}</p>}
            <p className="text-[13px] text-ink-2">
              บัญชี Pro ได้เครดิตประจำเดือน{pro?.monthlyCredits ? ` ${num(pro.monthlyCredits)} เครดิต` : ""}เองเมื่อเจ้าของบัญชีเปิด Edity ครั้งถัดไป และทุก 30 วันหลังจากนั้น
            </p>
          </>
        )}
        {(plan === "pro" || user.plan === "pro") && (
          <label className="grid gap-1 text-[14px]">
            {plan === "pro" ? "รับเงินมา (บาท)" : "คืนเงินให้ผู้ใช้ (บาท)"}
            <input
              inputMode="decimal"
              value={paid}
              onChange={(e) => (setPaid(typedBaht(e.target.value)), s.clear())}
              placeholder={plan === "pro" ? `เว้นว่างถ้าให้ฟรี${pro?.priceThb ? ` · ราคา ${baht(pro.priceThb)}/เดือน` : ""}` : "เว้นว่างถ้าไม่ได้คืนเงิน"}
              aria-invalid={money === null}
              className={cn(field, "tnum")}
            />
          </label>
        )}
        <Button type="submit" disabled={!canSave || s.busy}>
          {s.busy ? "กำลังบันทึก…" : label}
        </Button>
        <Feedback err={s.err} ok={s.ok} />
      </form>
    </Panel>
  );
}
