"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { AdminSettings } from "@/lib/api/types";
import { AdminPage } from "./AdminShell";
import { ErrorLine, Panel, TIER_LABEL, TableBox, bytes, kindLabel, num, usd } from "./ui";
import { Skeleton } from "@/components/ui/Skeleton";

/** what the server charges with right now; changed through the backend's environment variables */
export function Settings() {
  const { data, error, reload } = useApi<AdminSettings>("/v1/admin/settings");
  return (
    <AdminPage
      title="โมเดลและค่าระบบ"
      sub="ค่าที่เซิร์ฟเวอร์ใช้คิดต้นทุนและเครดิตอยู่ตอนนี้ แก้ได้ที่ Environment Variables ของโปรเจกต์ backend บน Vercel แล้ว deploy ใหม่"
    >
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!data ? (
        !error && <Skeleton className="h-[480px]" />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <Panel title="เครดิตและเฟสราคา">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm @md:grid-cols-2 @4xl:grid-cols-4">
              {data.pricingStage && <Item k="เฟสราคา" v={`เฟส ${data.pricingStage}`} env="PRICING_STAGE" />}
              <Item k="เครดิตต่อต้นทุน $1" v={num(data.creditsPerUsd)} env="CREDITS_PER_USD" />
              {data.proDiscountPct !== undefined && <Item k="ส่วนลดสมาชิก Pro (โหมดโปร)" v={`${data.proDiscountPct}%`} env="PRO_PLAN_DISCOUNT_PCT" />}
              <Item k="เครดิตต้อนรับสมาชิกใหม่" v={num(data.signupBonus)} env="CREDITS_SIGNUP_BONUS" />
              <Item k="ติดลบได้ถึง" v={`${num(data.overdraft)} เครดิต`} env="CREDITS_OVERDRAFT" />
              <Item k="อัตราแลกเปลี่ยน" v={`1 USD = ${data.usdThb} บาท`} env="USD_THB" />
              {data.providers && (
                <Item
                  k="ผู้ให้บริการที่เปิดใช้"
                  v={[data.providers.gemini && "Gemini", data.providers.openai && "OpenAI"].filter(Boolean).join(" + ") || "ยังไม่ตั้งค่า"}
                  env="GEMINI_API_KEY / OPENAI_API_KEY"
                />
              )}
              {data.tierMultipliers && (
                <Item k="ตัวคูณโหมด (สมดุล / โปร)" v={`${data.tierMultipliers.balanced}x / ${data.tierMultipliers.pro}x`} env="AI_TIER_MULT_*" />
              )}
            </dl>
            <p className="mt-4 rounded-2xl bg-n-100 px-4 py-3 text-sm text-ink-2">
              ทุก 1 บาทของต้นทุน AI หักผู้ใช้ประมาณ {(data.creditsPerUsd / data.usdThb).toFixed(1)} เครดิต ดูกำไรต่อแพ็กของแต่ละเฟสได้ที่{" "}
              <Link href="/admin/revenue" className="font-medium text-ink underline underline-offset-2">
                รายได้และราคา
              </Link>
            </p>
          </Panel>

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @4xl:grid-cols-2">
            <Panel title="ราคาโมเดลข้อความและวิดีโอ" sub="USD ต่อ 1 ล้านโทเคน">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink-2">
                  <tr>
                    <th className="pb-2 font-medium">โมเดล</th>
                    <th className="pb-2 text-right font-medium">เข้า</th>
                    <th className="pb-2 text-right font-medium">ออก</th>
                    <th className="pb-2 text-right font-medium">แคช</th>
                  </tr>
                </thead>
                <tbody>
                  {data.textPrices.map((p) => (
                    <tr key={p.model} className="border-t border-line-2">
                      <td className="py-2 pr-2 font-mono text-sm">{p.model}</td>
                      <td className="tnum py-2 text-right">{usd(p.in)}</td>
                      <td className="tnum py-2 text-right">{usd(p.out)}</td>
                      <td className="tnum py-2 text-right">{usd(p.cached)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-sm text-ink-2">โทเคนที่โมเดลใช้คิด (thinking) นับเป็นโทเคนออก</p>
            </Panel>
            <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
              <Panel title="ราคาสร้างภาพ" sub="USD ต่อภาพ">
                <table className="w-full text-sm">
                  <tbody>
                    {data.imagePrices.map((p) => (
                      <tr key={p.model} className="border-t border-line-2 first:border-t-0">
                        <td className="py-2 pr-2 font-mono text-sm">{p.model}</td>
                        <td className="tnum py-2 text-right">{usd(p.usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-sm text-ink-2">เปลี่ยนราคาได้ด้วย AI_PRICES_JSON</p>
              </Panel>
              <Panel title="แพ็กเกจ" sub={data.selfServePlans ? "ผู้ใช้สมัคร Pro เองได้" : "ผู้ใช้สมัคร Pro เองไม่ได้ ผู้ดูแลเปิดให้ทีละบัญชี"}>
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-ink-2">
                    <tr>
                      <th className="pb-2 font-medium">แพ็กเกจ</th>
                      <th className="pb-2 text-right font-medium">ราคา/เดือน</th>
                      <th className="pb-2 text-right font-medium">เครดิต/เดือน</th>
                      <th className="pb-2 text-right font-medium">พื้นที่วิดีโอ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.plans.map((p) => (
                      <tr key={p.id} className="border-t border-line-2">
                        <td className="py-2">{p.name}</td>
                        <td className="tnum py-2 text-right">{p.priceThb ? `฿${num(p.priceThb)}` : "ฟรี"}</td>
                        <td className="tnum py-2 text-right">{num(p.monthlyCredits)}</td>
                        <td className="tnum py-2 text-right">{p.storageBytes ? bytes(p.storageBytes) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>
          </div>

          <Panel
            title="โมเดลของแต่ละขั้น"
            sub={[
              "ถ้าโมเดลหลักไม่ว่าง ระบบลองตัวสำรองตามลำดับ",
              data.guardrailSec ? `คลิปยาวเกิน ${num(data.guardrailSec / 60)} นาทีในโหมดโปรอ่านด้วยโมเดลที่ถูกกว่า` : "",
            ]
              .filter(Boolean)
              .join(", ")}
          >
            <TableBox>
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-left text-xs text-ink-2">
                  <tr>
                    <th className="pb-2 pr-4 font-medium">ขั้น</th>
                    <th className="pb-2 pr-4 font-medium">{TIER_LABEL.pro}</th>
                    <th className="pb-2 font-medium">{TIER_LABEL.balanced}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.stages.map((s) => {
                    const when = s.stage === "review" ? data.reviewByTier : undefined;
                    return (
                      <tr key={s.stage} className="border-t border-line-2 align-top">
                        <td className="py-2 pr-4">
                          {kindLabel(s.stage)}
                          <span className="block font-mono text-xs text-ink-2">{s.stage}</span>
                        </td>
                        {s.pro && s.balanced ? (
                          <>
                            <StageCell model={s.pro} fallback={s.fallback?.pro} when={when && REVIEW_WHEN[when.pro]} />
                            <StageCell model={s.balanced} fallback={s.fallback?.balanced} when={when && REVIEW_WHEN[when.balanced]} />
                          </>
                        ) : (
                          <td colSpan={2} className="py-2">
                            <span className="font-mono text-sm">{s.model}</span>
                            <span className="block text-xs text-ink-2">ใช้ตัวเดียวกันทั้งสองโหมด</span>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableBox>
            <p className="mt-3 text-sm text-ink-2">
              เปลี่ยนทีละขั้นด้วย <code className="font-mono">AI_MODEL_PRO_ชื่อขั้น</code> หรือ <code className="font-mono">AI_MODEL_BALANCED_ชื่อขั้น</code>
            </p>
          </Panel>
        </div>
      )}
    </AdminPage>
  );
}

const REVIEW_WHEN = { always: "ตรวจทุกคลิป", auto: "ตรวจเมื่อแผนมีจุดน่าสงสัย" } as const;

function StageCell({ model, fallback, when }: { model: string; fallback?: string[]; when?: string }) {
  return (
    <td className="py-2 pr-4">
      <span className="font-mono text-sm">{model}</span>
      {when && <span className="block text-xs text-ink-2">{when}</span>}
      {!!fallback?.length && (
        <span className="block text-xs text-ink-2">
          สำรอง <span className="font-mono">{fallback.join(", ")}</span>
        </span>
      )}
    </td>
  );
}

function Item({ k, v, env }: { k: string; v: string; env: string }) {
  return (
    <div>
      <dt className="text-ink-2">{k}</dt>
      <dd className="tnum text-lg font-semibold">{v}</dd>
      <dd className="font-mono text-xs text-ink-2">{env}</dd>
    </div>
  );
}
