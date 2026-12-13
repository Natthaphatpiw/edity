"use client";

/**
 * Creator Hub → plan. Every figure comes from the server's plan table and the account's own work;
 * the savings box starts from real orders of the last 30 days, or from nothing.
 */
import { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { PlanId, PlanInfo, PlanState, ReferralSummary } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { fileSize } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { Field, NumberInput } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

const perMonth = (n: number | undefined, unit: string) => (n === undefined ? "–" : n < 0 ? "ไม่จำกัด" : `${n} ${unit}ต่อเดือน`);

/** what differs, worked out from the plan table; a row that is the same on both sides is left out */
function rowsOf(free: PlanInfo, pro: PlanInfo): [what: string, free: string | boolean, pro: string | boolean][] {
  const library = (p: PlanInfo) => `${fileSize(p.storageBytes)}${p.maxVideos ? ` หรือ ${p.maxVideos} คลิป` : ""}`;
  const all: [string, string | boolean, string | boolean][] = [
    ["ค่าบริการเมื่อมีคนจ้างผ่าน Edity", `${free.creatorFeePct ?? 0}%`, `${pro.creatorFeePct ?? 0}%`],
    ["เครดิต AI ทุกเดือน", free.monthlyCredits ? `${free.monthlyCredits} เครดิต` : false, pro.monthlyCredits ? `${pro.monthlyCredits} เครดิต` : false],
    ["ส่วนลดเมื่อใช้ AI โหมดโปร", free.proAiDiscountPct ? `${free.proAiDiscountPct}%` : false, pro.proAiDiscountPct ? `${pro.proAiDiscountPct}%` : false],
    ["คิดสคริปต์และเช็กคำเสี่ยง", perMonth(free.scriptsPerMonth, "ครั้ง"), perMonth(pro.scriptsPerMonth, "ครั้ง")],
    ["ลิงก์ให้ลูกค้าตรวจร่าง", perMonth(free.reviewLinksPerMonth, "ลิงก์"), perMonth(pro.reviewLinksPerMonth, "ลิงก์")],
    ["คลังวิดีโอ", library(free), library(pro)],
    ["สไตล์ตัดต่อที่จำไว้", `${free.styleLimit ?? 0} สไตล์`, `${pro.styleLimit ?? 0} สไตล์`],
    ["เทมเพลตพรีเมียม", "ปลดล็อกทีละชิ้นด้วยเครดิต", "ใช้ได้ทุกชิ้น"],
    ["ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ และไฟล์สรุปปีภาษี", false, true],
    ["เก็บใบ 50 ทวิ แยกตามปี", false, true],
    ["มีเดียคิท: เห็นชื่อร้านที่เข้ามาและคลิปที่ถูกกด", false, true],
    ["หน้ามีเดียคิทและหน้าตรวจร่างไม่มีชื่อ Edity", false, true],
  ];
  return all.filter(([, a, b]) => a !== b);
}

export function PlanPage() {
  const { data: plan, error, setData, reload } = useApi<PlanState>("/v1/hub/plan");
  const openCheckout = useCheckout((s) => s.openCheckout);

  if (error && !plan)
    return (
      <Page narrow>
        <Problem>{error}</Problem>
        <Button size="sm" variant="line" className="mt-3" onClick={reload}>
          ลองอีกครั้ง
        </Button>
      </Page>
    );
  if (!plan) return <Page narrow><div className="h-[50vh] animate-pulse rounded-[16px] bg-n-50" role="status" aria-label="กำลังโหลดแพ็กเกจ" /></Page>;

  const { pro, free } = plan.plans;
  const isPro = plan.plan === "pro";
  const buyPro = () =>
    openCheckout({
      kind: "pro_plan",
      heading: isPro ? "ต่ออายุ Edity Pro อีก 30 วัน" : `สมัคร Edity Pro ${baht(pro.priceThb)} ต่อเดือน`,
      ...(isPro ? {} : { sub: `จ่ายทีละเดือน ไม่ต่ออายุเอง${pro.monthlyCredits ? ` ได้ ${pro.monthlyCredits} เครดิตทันที` : ""}` }),
      onSuccess: reload,
    });

  return (
    <Page narrow>
      <PageHead title="แพ็กเกจ" sub={`Pro ${baht(pro.priceThb)} ต่อเดือน ค่าบริการรับงานลดจาก ${free.creatorFeePct}% เหลือ ${pro.creatorFeePct}% และได้เครื่องมือส่งงานลูกค้าครบชุด`} />

      <section aria-labelledby="now-h" className="mt-7 flex flex-wrap items-start justify-between gap-x-8 gap-y-5 rounded-[16px] border border-line px-5 py-5 sm:px-6">
        <div className="min-w-0 flex-1 basis-[280px]">
          <h2 id="now-h" className="text-[14px] font-semibold text-ink-2">
            ตอนนี้คุณใช้
          </h2>
          <p className="mt-0.5 text-[1.6rem] font-bold leading-tight">{isPro ? "Edity Pro" : "แพ็กเกจฟรี"}</p>
          <ul className="tnum mt-2.5 grid gap-1 text-[14.5px] text-ink-2">
            {isPro && <li>{plan.until ? `ใช้ได้ถึง ${thDate(plan.until)}` : "ไม่มีวันหมดอายุ"}</li>}
            {isPro && plan.nextCreditsAt && (
              <li>
                ได้อีก {pro.monthlyCredits} เครดิต วันที่ {thDate(plan.nextCreditsAt)}
              </li>
            )}
            <li>
              คลังวิดีโอใช้ไป {fileSize(plan.storage.usedBytes)} จาก {fileSize(plan.storage.limitBytes)} ({plan.storage.videos}
              {plan.storage.maxVideos ? ` จาก ${plan.storage.maxVideos}` : ""} คลิป)
            </li>
          </ul>
        </div>
        <div className="grid gap-2 max-sm:w-full">
          {/* an account with no end date has nothing to renew */}
          {(!isPro || plan.until) && (
            <Button variant={isPro ? "line" : "ink"} onClick={buyPro}>
              {isPro ? `ต่ออายุ 30 วัน ${baht(pro.priceThb)}` : `สมัคร Pro ${baht(pro.priceThb)}`}
            </Button>
          )}
          <Button variant={isPro ? "line" : "quiet"} onClick={() => openCheckout({ kind: "credits" })}>
            เติมเครดิต AI
          </Button>
        </div>
      </section>

      {!isPro && free.creatorFeePct !== undefined && pro.creatorFeePct !== undefined && <Savings real={plan.feeMath?.monthlyOrderVolume ?? 0} price={pro.priceThb} freePct={free.creatorFeePct} proPct={pro.creatorFeePct} credits={pro.monthlyCredits} />}

      <section aria-labelledby="cmp-h" className="mt-10">
        <h2 id="cmp-h" className="text-[1.15rem] font-bold">
          ฟรีกับ Pro ต่างกันตรงไหน
        </h2>
        <table className="mt-3 w-full border-collapse text-[14.5px]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2.5 pr-3 text-left font-medium text-ink-2">
                <span className="sr-only">สิ่งที่ได้</span>
              </th>
              <th scope="col" className="w-[26%] px-2 py-2.5 text-center font-semibold">
                ฟรี
              </th>
              <th scope="col" className="w-[30%] rounded-t-[12px] bg-n-50 px-2 py-2.5 text-center font-semibold">
                Pro
              </th>
            </tr>
          </thead>
          <tbody>
            {rowsOf(free, pro).map(([what, a, b]) => (
              <tr key={what} className="border-b border-line-2">
                <th scope="row" className="py-3 pr-3 text-left font-normal">
                  {what}
                </th>
                <td className="tnum px-2 py-3 text-center text-ink-2">
                  <Cell v={a} />
                </td>
                <td className="tnum bg-n-50 px-2 py-3 text-center font-medium">
                  <Cell v={b} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Referral />
      {plan.selfServe && <TestSwitch isPro={isPro} onDone={setData} />}

      <p className="mt-8 text-[14px] text-ink-2">
        ดูเครดิตคงเหลือและประวัติการใช้ได้ที่{" "}
        <Link href="/account#credits" className="font-semibold text-ink underline underline-offset-4">
          หน้าบัญชี
        </Link>
      </p>
    </Page>
  );
}

const Cell = ({ v }: { v: string | boolean }) =>
  v === true ? (
    <>
      <Mark kind="tick" className="mx-auto h-[18px] w-[18px] text-good" />
      <span className="sr-only">มี</span>
    </>
  ) : v === false ? (
    <span className="text-n-500">ไม่มี</span>
  ) : (
    v
  );

/** does the lower fee pay for the plan? Starts from the account's real orders; empty for someone new */
function Savings({ real, price, freePct, proPct, credits }: { real: number; price: number; freePct: number; proPct: number; credits: number }) {
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? (real > 0 ? String(real) : "");
  const volume = Number(value) || 0;
  const gap = freePct - proPct;
  const saved = Math.round((volume * gap) / 100);
  if (gap <= 0) return null;
  const even = Math.ceil((price * 100) / gap);
  return (
    <section aria-labelledby="fee-h" className="mt-8 rounded-[16px] bg-n-50 px-5 py-5 sm:px-6">
      <h2 id="fee-h" className="text-[1.15rem] font-bold">
        รับงานผ่าน Edity เดือนละ {baht(even)} ขึ้นไป ค่าบริการที่ลดลงคุ้มค่าแพ็กเกจ
      </h2>
      <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-[240px_minmax(0,1fr)] sm:items-end">
        <Field label="ค่าจ้างที่คุณรับผ่าน Edity ต่อเดือน" hint={real > 0 && typed === null ? "จากงานจริงของคุณใน 30 วันล่าสุด" : "ใส่ตัวเลขของคุณเอง"}>
          <NumberInput value={value} onChange={setTyped} suffix="บาท" placeholder="0" />
        </Field>
        <p aria-live="polite" className="tnum text-[15px] sm:pb-2.5">
          {volume <= 0 ? (
            <span className="text-ink-2">ใส่ยอดเพื่อดูว่าค่าบริการต่างกันเท่าไร</span>
          ) : (
            <>
              ค่าบริการลดลง <b>{baht(saved)}</b>{" "}
              {saved > price ? (
                <>
                  หักค่าแพ็กเกจแล้วเหลือเพิ่ม <b>{baht(saved - price)}</b>
                </>
              ) : saved === price ? (
                "เท่ากับค่าแพ็กเกจพอดี"
              ) : (
                `ยังน้อยกว่าค่าแพ็กเกจ ${baht(price - saved)}`
              )}
              {credits > 0 && <span className="block text-[13.5px] text-ink-2">ยังไม่นับ {credits} เครดิต AI ที่ได้ทุกเดือน</span>}
            </>
          )}
        </p>
      </div>
    </section>
  );
}

function Referral() {
  const { data: r, error, reload } = useApi<ReferralSummary>("/v1/referrals/me");
  const [copied, setCopied] = useState(false);
  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      document.querySelector<HTMLInputElement>("#ref-link")?.select();
    }
  };
  return (
    <section aria-labelledby="ref-h" className="mt-10 border-t border-line pt-8">
      <h2 id="ref-h" className="text-[1.15rem] font-bold">
        ชวนเพื่อนมาใช้ Edity
      </h2>
      {error ? (
        <p className="mt-2 text-[14.5px] text-ink-2">
          เปิดลิงก์ชวนเพื่อนไม่ได้: {error}{" "}
          <button type="button" onClick={reload} className="font-semibold text-ink underline underline-offset-4">
            ลองอีกครั้ง
          </button>
        </p>
      ) : !r ? (
        <div className="mt-3 h-[84px] animate-pulse rounded-[12px] bg-n-50" role="status" aria-label="กำลังโหลดลิงก์ชวนเพื่อน" />
      ) : (
        <>
          <p className="mt-1 max-w-[62ch] text-[14.5px] text-ink-2">
            เพื่อนสมัครผ่านลิงก์นี้และยืนยันอีเมล คุณกับเพื่อนได้คนละ {r.bonusCredits} เครดิต รับได้สูงสุด {r.maxReferrals} คน
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input id="ref-link" readOnly aria-label="ลิงก์ชวนเพื่อน" value={r.link} onFocus={(e) => e.target.select()} className="h-11 min-w-0 flex-1 basis-[240px] rounded-[12px] border border-line bg-n-50 px-3.5 text-[14.5px]" />
            <Button variant="line" onClick={() => void copy(r.link)}>
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
            </Button>
          </div>
          <p className="tnum mt-2 text-[14px] text-ink-2">
            {r.rewardedCount > 0 ? `ชวนสำเร็จ ${r.rewardedCount} คน ได้แล้ว ${r.totalCreditsEarned} เครดิต` : "ยังไม่มีเพื่อนที่สมัครครบขั้นตอน"}
            {r.pendingCount > 0 && ` · รอยืนยันอีเมล ${r.pendingCount} คน`}
          </p>
        </>
      )}
    </section>
  );
}

/** only on a server that lets accounts switch without paying (test mode) */
function TestSwitch({ isPro, onDone }: { isPro: boolean; onDone: (p: PlanState) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const change = async (to: PlanId) => {
    setBusy(true);
    setErr(null);
    try {
      const out = await api<PlanState & { creditsAdded: number; credits: number }>("/v1/hub/plan", { method: "POST", body: { plan: to } });
      onDone(out);
      const u = useSession.getState().user;
      if (u) useSession.setState({ user: { ...u, plan: out.plan, planUntil: out.until, credits: out.credits } });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "เปลี่ยนแพ็กเกจไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-8 flex flex-wrap items-center gap-3 rounded-[12px] border border-dashed border-n-300 px-4 py-3 text-[14px]">
      <span className="min-w-0 flex-1">เซิร์ฟเวอร์นี้อยู่ในโหมดทดสอบ สลับแพ็กเกจได้โดยไม่จ่ายเงิน</span>
      <Button size="sm" variant="line" disabled={busy} className={cn(busy && "opacity-60")} onClick={() => void change(isPro ? "free" : "pro")}>
        {isPro ? "กลับเป็นฟรี" : "เปิด Pro"}
      </Button>
      {err && <Problem className="basis-full">{err}</Problem>}
    </section>
  );
}
