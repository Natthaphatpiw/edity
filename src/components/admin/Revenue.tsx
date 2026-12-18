"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { AdminPricing, AdminRevenue, PricingRates } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { chipClass } from "@/components/ui/Pick";
import { inputClass } from "@/components/workspace/form";
import { AdminPage } from "./AdminShell";
import { creditCostThb, creditsFor, margin } from "./economics";
import { ErrorLine, Nothing, Panel, RangePicker, Stat, Stats, TIER_LABEL, TableBox, baht, dateTime, num, pct, thb, useDays } from "./ui";
import { Skeleton } from "@/components/ui/Skeleton";

/** margins under this are printed in red */
const LOW_MARGIN = 0.1;
/** the planned steps of CREDITS_PER_USD between stage 1 and stage 3 */
const STEPS = [60, 68, 76, 85, 98, 115];

/** what a sale was, for the ids that are not credit packs (the server's own names, see lib/revenue.ts) */
const ITEM_LABEL: Record<string, string> = {
  "pro-plan": "แพ็กเกจ Pro",
  custom: "เติมเครดิตจำนวนอื่น",
  employer_pro: "Employer Pro",
  agency_plan: "Agency",
  job_featured: "ดันประกาศงาน",
  profile_boost: "ดันโปรไฟล์",
  "fee-order": "ส่วนของ Edity จากงานที่จบ",
  "fee-style_pack": "ส่วนของ Edity จาก Style Pack",
};

export function Revenue() {
  const [days, setDays] = useDays();
  const { data, error, reload } = useApi<AdminRevenue>(`/v1/admin/revenue?days=${days}`);
  return (
    <AdminPage
      title="รายได้และราคา"
      sub="เงินที่จ่ายในแอปและที่ผู้ดูแลบันทึก เทียบกับต้นทุน AI จริง และกำไรต่อแพ็กในแต่ละเฟสราคา"
      action={<RangePicker days={days} onChange={setDays} />}
    >
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!data ? !error && <Skeleton className="h-[560px]" /> : <Body r={data} />}
    </AdminPage>
  );
}

function Body({ r }: { r: AdminRevenue }) {
  const p = r.pricing;
  const fx = p.usdThb;
  const costThb = r.cost.totalUsd * fx;
  const left = r.income.totalThb - costThb;
  const packName = (id: string) => p.packs.find((x) => x.id === id)?.name;
  const listed = [
    ...p.packs.map((x) => ({ id: x.id, name: `${x.name} (${num(x.credits)} เครดิต)`, price: baht(x.priceThb) })),
    { id: "pro-plan", name: ITEM_LABEL["pro-plan"], price: `${baht(p.proPlan.priceThb)}/เดือน` },
    { id: "custom", name: ITEM_LABEL.custom, price: "-" },
  ];
  // anything else that sold in this range (employer plans, promotions, fees) follows the fixed rows
  const others = r.byPack.filter((b) => !listed.some((x) => x.id === b.id)).map((b) => ({ id: b.id, name: ITEM_LABEL[b.id] ?? b.id, price: "-" }));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Stats>
        <Stat label="รายได้ที่บันทึก" value={baht(r.income.totalThb)} sub={`${num(r.income.sales)} รายการ จาก ${num(r.income.payers)} บัญชี, ทั้งหมด ${baht(r.income.allTimeThb)}`} />
        <Stat label="ต้นทุน AI" value={baht(costThb, true)} sub={`ในนี้ทดลองใช้ฟรี ${thb(r.cost.freeUsd, fx)}`} />
        <Stat
          label="เหลือหลังหักต้นทุน AI"
          value={<span className={left < 0 ? "text-bad" : undefined}>{baht(left, true)}</span>}
          sub={r.income.totalThb > 0 ? `${pct(left / r.income.totalThb)} ของรายได้` : "ยังไม่มีรายได้ในช่วงนี้"}
        />
        <Stat
          label="เครดิตที่ผู้ใช้ยังถืออยู่"
          value={num(r.credits.outstanding)}
          sub={`ถ้าใช้หมดเป็นต้นทุน AI ราว ${baht(r.credits.outstanding * creditCostThb(p, fx), true)}`}
        />
        <Stat label="จากเครดิต" value={baht(r.income.packThb)} />
        <Stat label="จากแพ็กเกจ" value={baht(r.income.planThb)} sub="Pro, Employer Pro และ Agency" />
        <Stat label="จากตลาดงาน" value={baht(r.income.marketThb)} sub="ค่าบริการ ส่วนแบ่ง Style Pack และการดันประกาศ" />
        <Stat
          label="พักไว้ใน Safe Pay ตอนนี้"
          value={baht(r.income.heldThb)}
          sub={
            <>
              เงินของผู้จ้าง ไม่นับเป็นรายได้{" "}
              <Link href="/admin/money" className="font-medium text-ink underline underline-offset-4">
                จัดการเงิน
              </Link>
            </>
          }
        />
      </Stats>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-2">
        <Panel title="ขายอะไรไปบ้าง" sub="ยอดที่จ่ายในแอปขึ้นเอง ยอดที่รับนอกแอปบันทึกได้ที่หน้าบัญชีของผู้ใช้">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-2">
              <tr>
                <th className="pb-2 font-medium">รายการ</th>
                <th className="pb-2 text-right font-medium">ราคา</th>
                <th className="pb-2 pl-3 text-right font-medium">ขายได้</th>
                <th className="pb-2 pl-3 text-right font-medium">รับเงิน</th>
              </tr>
            </thead>
            <tbody>
              {[...listed, ...others].map((x) => {
                const s = r.byPack.find((b) => b.id === x.id);
                return (
                  <tr key={x.id} className="border-t border-line-2">
                    <td className="py-2 pr-2">{x.name}</td>
                    <td className="tnum whitespace-nowrap py-2 text-right text-ink-2">{x.price}</td>
                    <td className="tnum py-2 pl-3 text-right">{num(s?.sales ?? 0)}</td>
                    <td className="tnum py-2 pl-3 text-right font-semibold">{baht(s?.thb ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel title="เครดิตเข้าและออก" sub="นับเป็นเครดิตในช่วงนี้">
          <dl className="divide-y divide-line-2 text-sm">
            {(
              [
                ["ขายไป (หักที่คืนเงินแล้ว)", r.credits.sold],
                ["เครดิตต้อนรับสมาชิกใหม่", r.credits.bonus],
                ["เครดิตประจำเดือนของ Pro", r.credits.plan],
                ["ผู้ดูแลปรับให้โดยไม่มีการรับเงิน", r.credits.gifted],
                ["หักไปจากการใช้ AI", -r.credits.charged],
                ["ส่วนลดที่สมาชิก Pro ได้ในโหมดโปร", r.credits.discounted],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-2">
                <dt className="text-ink-2">{k}</dt>
                <dd className="tnum font-semibold">{num(v)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <Panel
        title="ต้นทุนต่อคลิป: ของจริงเทียบกับที่ประเมินไว้"
        sub="กำไรต่อแพ็กด้านล่างตั้งอยู่บนค่าประเมิน ถ้าของจริงสูงกว่า เครดิตที่หักต่อคลิปจะสูงกว่าที่เว็บบอกผู้ใช้"
      >
        <TableBox>
          <table className="w-full min-w-[680px] text-sm">
            <thead className="text-left text-xs text-ink-2">
              <tr>
                <th className="pb-2 font-medium">โหมด</th>
                <th className="pb-2 text-right font-medium">คลิปที่ตัด</th>
                <th className="pb-2 text-right font-medium">ต้นทุนจริงเฉลี่ย</th>
                <th className="pb-2 text-right font-medium">ที่ประเมินไว้</th>
                <th className="pb-2 text-right font-medium">ต่างกัน</th>
                <th className="pb-2 text-right font-medium">เครดิตเฉลี่ย</th>
                <th className="pb-2 text-right font-medium">ตรวจซ้ำ</th>
                <th className="pb-2 text-right font-medium">มีคลิปต้นแบบ</th>
              </tr>
            </thead>
            <tbody>
              {(["pro", "balanced"] as const).map((t) => {
                const c = r.clips[t];
                const diff = c.clips ? c.avgUsd / c.expectedUsd - 1 : 0;
                return (
                  <tr key={t} className="border-t border-line-2">
                    <td className="py-2 pr-2">{TIER_LABEL[t]}</td>
                    <td className="tnum py-2 text-right">{num(c.clips)}</td>
                    <td className="tnum py-2 text-right font-semibold">{c.clips ? thb(c.avgUsd, fx) : "-"}</td>
                    <td className="tnum py-2 text-right text-ink-2">{thb(c.expectedUsd, fx)}</td>
                    <td className={cn("tnum py-2 text-right", diff > 0.2 && "font-semibold text-bad")}>{c.clips ? `${diff > 0 ? "+" : ""}${pct(diff)}` : "-"}</td>
                    <td className="tnum py-2 text-right">{c.clips ? c.avgCredits.toFixed(1) : "-"}</td>
                    <td className="tnum py-2 text-right text-ink-2">{c.clips ? pct(c.reviewed / c.clips) : "-"}</td>
                    <td className="tnum py-2 text-right text-ink-2">{c.clips ? pct(c.withReference / c.clips) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableBox>
        <p className="mt-3 text-sm text-ink-2">นับเฉพาะคลิปที่วางแผนตัดต่อเสร็จ ไม่รวมค่าวาดภาพและการแก้ในแชต คลิปยังน้อยตัวเลขเฉลี่ยจะแกว่งมาก</p>
      </Panel>

      <Stages p={p} />

      <Panel title="รายการรับเงินล่าสุด" sub="50 รายการล่าสุดในช่วงนี้ รวมการคืนเงิน">
        {r.sales.length === 0 ? (
          <Nothing>ยังไม่มีการบันทึกรับเงินในช่วงนี้</Nothing>
        ) : (
          <TableBox className="max-h-[34rem]">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs text-ink-2">
                <tr>
                  <th className="pb-2 font-medium">เวลา</th>
                  <th className="pb-2 font-medium">บัญชี</th>
                  <th className="pb-2 font-medium">รายการ</th>
                  <th className="pb-2 font-medium">บันทึกโดย</th>
                  <th className="pb-2 text-right font-medium">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>
                {r.sales.map((s) => (
                  <tr key={s.id} className="border-t border-line-2 align-top">
                    <td className="tnum whitespace-nowrap py-2 pr-3 text-ink-2">{dateTime(s.at)}</td>
                    <td className="py-2 pr-3">
                      {s.target ? (
                        <>
                          <Link href={`/admin/users/${s.target.id}`} className="font-medium hover:underline">
                            {s.target.name}
                          </Link>
                          <span className="block text-xs text-ink-2">{s.target.email}</span>
                        </>
                      ) : (
                        <span className="text-ink-2">บัญชีที่ถูกลบ</span>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      {s.kind !== "credits"
                        ? (ITEM_LABEL[s.pack ?? ""] ?? s.pack ?? (s.kind === "plan" ? "แพ็กเกจ" : "ตลาดงาน"))
                        : `${s.pack ? `แพ็ก ${packName(s.pack) ?? s.pack} ` : ""}${(s.credits ?? 0) > 0 ? "+" : ""}${num(s.credits ?? 0)} เครดิต`}
                    </td>
                    <td className="py-2 pr-3 text-ink-2">{s.admin ?? "ระบบ"}</td>
                    <td className={cn("tnum py-2 text-right font-semibold", s.thb < 0 && "text-bad")}>{baht(s.thb)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
        )}
      </Panel>
    </div>
  );
}

type Column = PricingRates & { key: string; title: string; note?: string; now?: boolean };

const field = cn(inputClass, "tnum !h-11 !w-24 !bg-white !text-sm");

/** the three price stages side by side, with a column to try other numbers in. Nothing here changes the server. */
function Stages({ p }: { p: AdminPricing }) {
  const [cpu, setCpu] = useState("");
  const [mult, setMult] = useState("");
  const [off, setOff] = useState("");
  const read = (v: string, fallback: number, min: number, max: number) => {
    const n = Number(v);
    return v.trim() && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const trying = !!(cpu || mult || off);
  const custom = p.overrides.length > 0;

  const tried: PricingRates = {
    creditsPerUsd: read(cpu, p.creditsPerUsd, 1, 1000),
    tierMultipliers: { balanced: p.tierMultipliers.balanced, pro: read(mult, p.tierMultipliers.pro, 0.1, 5) },
    proDiscountPct: Math.round(read(off, p.proDiscountPct, 0, 50)),
  };
  const cols: Column[] = [
    ...p.presets.map((s) => ({ ...s, key: `s${s.stage}`, title: `เฟส ${s.stage}`, note: ["เปิดตัว", "ขยายฐาน", "เก็บกำไร"][s.stage - 1], now: !custom && s.stage === p.stage })),
    ...(custom ? [{ creditsPerUsd: p.creditsPerUsd, tierMultipliers: p.tierMultipliers, proDiscountPct: p.proDiscountPct, key: "now", title: "ใช้อยู่ตอนนี้", note: `เฟส ${p.stage} ที่ปรับค่าเอง`, now: true }] : []),
    ...(trying ? [{ ...tried, key: "try", title: "ที่กำลังลอง" }] : []),
  ];
  const fx = p.usdThb;
  const u = p.typicalUsd;
  const env = [
    tried.creditsPerUsd !== p.creditsPerUsd && `CREDITS_PER_USD=${tried.creditsPerUsd}`,
    tried.tierMultipliers.pro !== p.tierMultipliers.pro && `AI_TIER_MULT_PRO=${tried.tierMultipliers.pro}`,
    tried.proDiscountPct !== p.proDiscountPct && `PRO_PLAN_DISCOUNT_PCT=${tried.proDiscountPct}`,
  ].filter(Boolean);

  const group = (title: string, sub?: string) => ({ title, sub });
  const row = (label: string, cell: (c: Column) => ReactNode, sub?: string) => ({ label, cell, sub });
  const m = (v: number) => <span className={v < LOW_MARGIN ? "font-semibold text-bad" : undefined}>{pct(v)}</span>;

  const rows: (ReturnType<typeof group> | ReturnType<typeof row>)[] = [
    row("เครดิตต่อต้นทุน $1", (c) => num(c.creditsPerUsd), "CREDITS_PER_USD"),
    row("ตัวคูณ สมดุล / โปร", (c) => `${c.tierMultipliers.balanced}x / ${c.tierMultipliers.pro}x`, "AI_TIER_MULT_*"),
    row("ส่วนลดสมาชิก Pro ในโหมดโปร", (c) => `${c.proDiscountPct}%`, "PRO_PLAN_DISCOUNT_PCT"),
    group("เครดิตที่ผู้ใช้จ่าย"),
    row("ตัดคลิป โหมดสมดุล", (c) => num(creditsFor(c, u.balanced.clip, "balanced"))),
    row("ตัดคลิป โหมดโปร", (c) => num(creditsFor(c, u.pro.clip, "pro"))),
    row("ตัดคลิป โหมดโปร (สมาชิก Pro)", (c) => num(creditsFor(c, u.pro.clip, "pro", true))),
    row("แก้ในแชต สมดุล / โปร", (c) => `${num(creditsFor(c, u.balanced.revise, "balanced"))} / ${num(creditsFor(c, u.pro.revise, "pro"))}`),
    group("ต้นทุน AI ของเรา"),
    row("ต่อ 1 เครดิต", (c) => baht(creditCostThb(c, fx), true)),
    row("ต่อ 1 เครดิต เมื่อสมาชิก Pro ใช้โหมดโปร", (c) => baht(creditCostThb(c, fx, "pro", true), true)),
    row(`เครดิตต้อนรับ ${num(p.signupBonus)} ต่อบัญชีใหม่`, (c) => baht(p.signupBonus * creditCostThb(c, fx), true)),
    row(`เครดิตต้อนรับ รวมที่ติดลบได้อีก ${num(p.overdraft)}`, (c) => baht((p.signupBonus + p.overdraft) * creditCostThb(c, fx), true)),
    group("กำไรขั้นต้นต่อแพ็ก", "ตัวแรกคือผู้ใช้ทั่วไป ตัวหลังคือสมาชิก Pro ที่ใช้โหมดโปรทั้งหมด"),
    ...p.packs.map((k) =>
      row(
        `${k.name} ${baht(k.priceThb)}`,
        (c) => (
          <>
            {m(margin(k.priceThb, k.credits, creditCostThb(c, fx)))} / {m(margin(k.priceThb, k.credits, creditCostThb(c, fx, "pro", true)))}
          </>
        ),
        `${num(k.credits)} เครดิต${k.bonus ? ` (แถม ${num(k.bonus)})` : ""}`,
      ),
    ),
    group(`กำไรขั้นต้นของแพ็กเกจ Pro ${baht(p.proPlan.priceThb)}/เดือน`, `คิดว่าใช้ ${num(p.proPlan.monthlyCredits)} เครดิตในโหมดโปรทั้งหมด`),
    row("ใช้เครดิตครบ", (c) => m(margin(p.proPlan.priceThb, p.proPlan.monthlyCredits, creditCostThb(c, fx, "pro", true)))),
    row("ใช้เครดิต 70%", (c) => m(margin(p.proPlan.priceThb, p.proPlan.monthlyCredits * 0.7, creditCostThb(c, fx, "pro", true)))),
  ];

  return (
    <Panel
      title="เฟสราคา"
      sub={
        custom
          ? `ใช้เฟส ${p.stage} อยู่ และปรับค่าเองที่ ${p.overrides.join(", ")}`
          : `ใช้เฟส ${p.stage} อยู่ เปลี่ยนด้วย PRICING_STAGE ของโปรเจกต์ backend บน Vercel แล้ว deploy ใหม่`
      }
    >
      <div className="rounded-2xl bg-n-100 p-4">
        <p className="text-sm font-medium">ลองค่าอื่นก่อนเปลี่ยนจริง</p>
        <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-3">
          <div className="grid grid-cols-1 gap-1 text-sm text-ink-2">
            <label htmlFor="try-cpu">เครดิตต่อต้นทุน $1</label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input id="try-cpu" inputMode="decimal" value={cpu} placeholder={String(p.creditsPerUsd)} onChange={(e) => setCpu(e.target.value.replace(/[^\d.]/g, ""))} className={field} />
              {STEPS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={cpu === String(s)}
                  onClick={() => setCpu(cpu === String(s) ? "" : String(s))}
                  className={chipClass(cpu === String(s), cn("tnum !px-3.5", cpu !== String(s) && "!bg-white hover:!bg-n-50"))}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <label className="grid grid-cols-1 gap-1 text-sm text-ink-2">
            ตัวคูณโหมดโปร
            <input inputMode="decimal" value={mult} placeholder={String(p.tierMultipliers.pro)} onChange={(e) => setMult(e.target.value.replace(/[^\d.]/g, ""))} className={field} />
          </label>
          <label className="grid grid-cols-1 gap-1 text-sm text-ink-2">
            ส่วนลดสมาชิก Pro (%)
            <input inputMode="numeric" value={off} placeholder={String(p.proDiscountPct)} onChange={(e) => setOff(e.target.value.replace(/[^\d]/g, ""))} className={field} />
          </label>
          {trying && (
            <Button variant="quiet" size="sm" onClick={() => (setCpu(""), setMult(""), setOff(""))}>
              ล้างค่าที่ลอง
            </Button>
          )}
        </div>
        <p className="mt-2 text-sm text-ink-2">
          {env.length ? (
            <>
              ถ้าจะใช้ค่านี้จริง ตั้งที่ backend บน Vercel แล้ว deploy ใหม่: <code className="select-all font-mono text-ink">{env.join(" ")}</code>
            </>
          ) : (
            "ค่าที่ลองแสดงเป็นคอลัมน์ขวาสุดของตาราง ไม่มีผลกับผู้ใช้"
          )}
        </p>
      </div>

      <div role="group" aria-label="กราฟ" tabIndex={0} className="relative mt-4 overflow-x-auto">
        <table className={cn("w-full text-sm", cols.length > 3 ? "min-w-[580px]" : "min-w-[470px]")}>
          <thead>
            <tr>
              <th className="w-[32%] pb-2 text-left text-xs font-medium text-ink-2 @3xl:w-auto">
                <span className="sr-only">รายการ</span>
              </th>
              {cols.map((c) => (
                <th key={c.key} scope="col" className={cn("rounded-t-xl px-2 pb-2 pt-2 @2xl:px-3 text-right align-top font-semibold", c.now && "bg-note-sky", c.key === "try" && "bg-n-100")}>
                  {c.title}
                  <span className="block text-xs font-normal text-ink-2">{c.now ? (c.key === "now" ? c.note : `${c.note}, ใช้อยู่`) : c.note}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) =>
              "title" in x ? (
                <tr key={x.title} className="border-t border-line-2">
                  <th colSpan={cols.length + 1} scope="colgroup" className="pb-1 pt-4 text-left text-sm font-semibold">
                    {x.title}
                    {x.sub && <span className="block text-xs font-normal text-ink-2">{x.sub}</span>}
                  </th>
                </tr>
              ) : (
                <tr key={x.label} className="border-t border-line-2">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    {x.label}
                    {x.sub && <span className="block text-xs text-ink-2">{x.sub}</span>}
                  </th>
                  {cols.map((c) => (
                    <td key={c.key} className={cn("tnum whitespace-nowrap px-2 py-2 text-right @2xl:px-3", c.now && "bg-note-sky", c.key === "try" && "bg-n-100")}>
                      {x.cell(c)}
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-ink-2">
        คิดที่ 1 USD = {fx} บาท กำไรยังไม่หักค่าธรรมเนียมรับเงิน VAT และค่าเก็บวิดีโอของสมาชิก Pro ตัวแดงคือต่ำกว่า {pct(LOW_MARGIN)} เมื่อขึ้นอัตรา เครดิตที่ขายไปแล้วจะตัดคลิปได้น้อยลง
      </p>
    </Panel>
  );
}
