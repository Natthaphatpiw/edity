"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { AdminCreditChange, AdminSettings, AdminUserDetail, AdminUserPatch, AdminUserRow, CreditPack, PlanId, PlanInfo, UserStatus } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button, buttonClass } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { chipClass, Options, Segmented } from "@/components/ui/Pick";
import { inputClass } from "@/components/workspace/form";
import { AdminPage } from "./AdminShell";
import {
  ErrorLine,
  Nothing,
  Panel,
  STATUS_LABEL,
  ShareBar,
  Skeleton,
  Stat,
  Stats,
  StatusBadge,
  TIER_LABEL,
  TableBox,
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
    <Link href="/admin/users" className={buttonClass("line", "sm")}>
      <ArrowLeft size={15} aria-hidden />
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
        <Facts as="span">
          {u.email}
          {u.role === "brand" ? "นายจ้าง" : "ครีเอเตอร์"}
          <>สมัครเมื่อ {dateTime(u.createdAt)}</>
          {!u.emailVerified && <span className="text-bad">ยังไม่ยืนยันอีเมล</span>}
          {u.isAdmin && "ผู้ดูแลระบบ"}
        </Facts>
      }
      action={back}
    >
      <Stats>
        <Stat label="เครดิตคงเหลือ" value={num(u.credits)} sub={<StatusBadge status={u.status} />} />
        <Stat label="ต้นทุน AI 30 วัน" value={thb(u.costUsd, rate)} sub={`${usd(u.costUsd)}, ${num(u.runs)} งาน`} />
        <Stat label="ต้นทุน AI ทั้งหมด" value={thb(u.costAllUsd, rate)} sub={u.paidThb ? `จ่ายมาแล้ว ${baht(u.paidThb)}` : usd(u.costAllUsd)} />
        <Stat
          label="แพ็กเกจ"
          value={u.plan === "pro" ? "Pro" : "ฟรี"}
          sub={u.plan === "pro" ? (u.planUntil ? `ถึง ${dateTime(u.planUntil)}` : "ไม่มีวันหมดอายุ") : `ใช้งานล่าสุด ${ago(u.lastSeen)}`}
        />
      </Stats>

      {/* what an admin can change stays beside the history it is decided from; on a narrow page it comes first */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @2xl:grid-cols-2 @2xl:[&>:first-child]:row-span-2 @4xl:col-start-2 @4xl:[&>:first-child]:row-span-1 @4xl:row-start-1 @4xl:grid-cols-[minmax(0,1fr)]">
          <CreditForm user={u} onDone={changed} packs={settings?.pricing?.packs ?? []} />
          <StatusForm user={u} onDone={changed} />
          <PlanForm user={u} onDone={changed} pro={settings?.plans.find((p) => p.id === "pro")} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:col-start-1 @4xl:row-start-1">
          <Panel title="ต้นทุนแยกตามประเภทงาน" sub="ตั้งแต่สมัคร">
            {data.byKind.length === 0 ? (
              <Nothing>บัญชีนี้ยังไม่เคยใช้ AI</Nothing>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink-2">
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
            <p className="mt-4 text-sm text-ink-2">
              คลังวิดีโอ {num(data.storage.videos)} ไฟล์, {bytes(data.storage.usedBytes)}
              {data.creatorId && (
                <>
                  {", "}
                  <Link href={`/hire/creators/${data.creatorId}`} className="text-sky-deep hover:underline">
                    ดูโปรไฟล์ครีเอเตอร์
                  </Link>
                </>
              )}
            </p>
          </Panel>
          <Panel title="สิ่งที่ผู้ดูแลเปลี่ยนในบัญชีนี้">
            {data.actions.length === 0 ? (
              <Nothing>ยังไม่มีการเปลี่ยนแปลงจากผู้ดูแล</Nothing>
            ) : (
              <ol className="-my-2.5 divide-y divide-line-2">
                {data.actions.map((a) => (
                  <li key={a.id} className="py-2.5 text-sm">
                    <p>{describeAction(a)}</p>
                    <p className="text-xs text-ink-2">
                      {dateTime(a.at)}, โดย {a.admin?.name ?? "บัญชีที่ถูกลบ"}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
          <Panel title="ประวัติเครดิตและการใช้ AI" sub="ทุกครั้งที่เรียกโมเดล พร้อมโทเคนและต้นทุนจริง (150 รายการล่าสุด)">
            {data.ledger.length === 0 ? (
              <Nothing>ยังไม่มีรายการ</Nothing>
            ) : (
              <TableBox className="max-h-[560px]">
                <table className="w-full min-w-[690px] text-sm">
                  <thead className="text-left text-xs text-ink-2">
                    <tr>
                      <th className="px-2 py-2 font-medium first:pl-0 last:pr-0">เวลา</th>
                      <th className="px-2 py-2 font-medium first:pl-0 last:pr-0">รายการ</th>
                      <th className="px-2 py-2 font-medium first:pl-0 last:pr-0">โมเดล</th>
                      <th className="px-2 py-2 text-right font-medium first:pl-0 last:pr-0">โทเคนเข้า / ออก</th>
                      <th className="px-2 py-2 text-right font-medium first:pl-0 last:pr-0">ต้นทุน</th>
                      <th className="px-2 py-2 text-right font-medium first:pl-0 last:pr-0">เครดิต</th>
                      <th className="px-2 py-2 text-right font-medium first:pl-0 last:pr-0">คงเหลือ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ledger.map((l) => (
                      <tr key={l.id} className="border-t border-line-2 align-top">
                        <td className="tnum whitespace-nowrap px-2 py-2 first:pl-0 last:pr-0 text-ink-2">{dateTime(l.at)}</td>
                        <td className="px-2 py-2 first:pl-0 last:pr-0">
                          {kindLabel(l.kind)}
                          {l.free && <Tag tone="sky" className="ml-1.5 !min-h-5 !px-2">ฟรี</Tag>}
                          {l.tier && (
                            <span className="block text-xs text-ink-2">
                              {TIER_LABEL[l.tier]}
                              {l.discountPct ? `, ลดสมาชิก Pro ${l.discountPct}%` : ""}
                            </span>
                          )}
                          {l.note && <span className="block text-xs text-ink-2">{l.note}</span>}
                        </td>
                        <td className="px-2 py-2 first:pl-0 last:pr-0 font-mono text-xs text-ink-2">{l.model ?? "-"}</td>
                        <td className="tnum whitespace-nowrap px-2 py-2 first:pl-0 last:pr-0 text-right text-ink-2">
                          {l.inputTokens !== undefined ? `${compact(l.inputTokens)} / ${compact(l.outputTokens ?? 0)}` : "-"}
                        </td>
                        <td className="tnum whitespace-nowrap px-2 py-2 first:pl-0 last:pr-0 text-right">{l.costUsd !== undefined ? thb(l.costUsd, rate) : "-"}</td>
                        <td className={cn("tnum px-2 py-2 first:pl-0 last:pr-0 text-right font-semibold", l.charged > 0 && "text-good")}>
                          {l.charged > 0 ? `+${num(l.charged)}` : l.charged < 0 ? num(l.charged) : "0"}
                        </td>
                        <td className="tnum px-2 py-2 first:pl-0 last:pr-0 text-right text-ink-2">{num(l.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableBox>
            )}
          </Panel>
        </div>
      </div>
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
    <p role="status" className={cn("min-h-5 text-sm", err ? "text-bad" : "text-good")}>
      {err ?? ok ?? ""}
    </p>
  );
}

const field = cn(inputClass, "!h-11");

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
      <form onSubmit={submit} className="grid grid-cols-1 gap-3">
        <Segmented
          label="เพิ่มหรือหัก"
          size="sm"
          className="flex w-full"
          value={mode}
          options={[
            ["add", "เพิ่มเครดิต"],
            ["take", "หักเครดิต"],
          ]}
          onChange={(k) => (setMode(k), setPack(null), setConfirming(false), s.clear())}
        />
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
                className={cn("rounded-2xl border-[1.5px] bg-white px-3 py-2 text-left transition-colors", pack === p.id ? "border-ink" : "border-line hover:border-n-300")}
              >
                <span className="block text-sm font-medium">
                  {p.name} <span className="tnum">{baht(p.priceThb)}</span>
                </span>
                <span className="tnum block text-xs text-ink-2">{num(p.credits)} เครดิต</span>
              </button>
            ))}
          </div>
        )}
        <label className="grid grid-cols-1 gap-1 text-sm">
          จำนวนเครดิต
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => (setAmount(e.target.value.replace(/[^\d]/g, "")), setPack(null), setConfirming(false), s.clear())}
            placeholder="เช่น 100"
            className={cn(field, "tnum")}
          />
        </label>
        <label className="grid grid-cols-1 gap-1 text-sm">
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
        <label className="grid grid-cols-1 gap-1 text-sm">
          เหตุผล (ผู้ใช้เห็นในประวัติเครดิต)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={money ? "เว้นว่างได้ ระบบใส่แพ็กและจำนวนเงินให้" : "เช่น ชดเชยงานที่มีปัญหา"} className={field} />
        </label>
        {confirming && valid ? (
          <div className="rounded-2xl bg-n-100 p-4 text-sm">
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
            <div className="mt-3 flex gap-2">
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
        className="grid grid-cols-1 gap-3"
      >
        <Options<UserStatus>
          label="สถานะ"
          className="gap-2 sm:!grid-cols-1"
          value={pick}
          onChange={(k) => (setPick(k), s.clear())}
          options={(["standard", "trial", "suspended"] as const).map((k) => ({
            key: k,
            title: (
              <>
                {STATUS_LABEL[k]}
                {user.status === k && <span className="ml-2 text-xs font-normal text-ink-2">ตอนนี้</span>}
              </>
            ),
            text: STATUS_HELP[k],
          }))}
        />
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
        className="grid grid-cols-1 gap-3"
      >
        <Segmented
          label="แพ็กเกจ"
          size="sm"
          className="flex w-full"
          value={plan}
          options={[
            ["free", "ฟรี"],
            ["pro", "Pro"],
          ]}
          onChange={(k) => (setPlan(k), s.clear())}
        />
        {plan === "pro" && (
          <>
            <label className="grid grid-cols-1 gap-1 text-sm">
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
                <button key={v} type="button" disabled={forever} onClick={() => setDays(String(v))} className={chipClass(false, "!min-h-10 !px-3.5 pointer-coarse:!min-h-11")}>
                  {v === 365 ? "1 ปี" : `${v} วัน`}
                </button>
              ))}
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={forever} onChange={(e) => setForever(e.target.checked)} className="h-4 w-4 accent-ink" />
              ไม่มีวันหมดอายุ
            </label>
            {!forever && validDays && <p className="text-sm text-ink-2">Pro จะใช้ได้ถึง {dateTime(proUntil(user, d))}</p>}
            <p className="text-sm text-ink-2">
              บัญชี Pro ได้เครดิตประจำเดือน{pro?.monthlyCredits ? ` ${num(pro.monthlyCredits)} เครดิต` : ""}เองเมื่อเจ้าของบัญชีเปิด Edity ครั้งถัดไป และทุก 30 วันหลังจากนั้น
            </p>
          </>
        )}
        {(plan === "pro" || user.plan === "pro") && (
          <label className="grid grid-cols-1 gap-1 text-sm">
            {plan === "pro" ? "รับเงินมา (บาท)" : "คืนเงินให้ผู้ใช้ (บาท)"}
            <input
              inputMode="decimal"
              value={paid}
              onChange={(e) => (setPaid(typedBaht(e.target.value)), s.clear())}
              placeholder={plan === "pro" ? `เว้นว่างถ้าให้ฟรี${pro?.priceThb ? `, ราคา ${baht(pro.priceThb)}/เดือน` : ""}` : "เว้นว่างถ้าไม่ได้คืนเงิน"}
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
