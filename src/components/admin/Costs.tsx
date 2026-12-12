"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { AdminDay, AdminOverview } from "@/lib/api/types";
import { AdminPage } from "./AdminShell";
import { DailyChart } from "./DailyChart";
import { ErrorLine, Panel, RangePicker, ShareBar, Skeleton, Stat, StatusBadge, compact, kindLabel, num, thb, usd, useDays } from "./ui";

const PAID = "#257de0";
const TRIAL = "#f47230";

export function Costs() {
  const [days, setDays] = useDays();
  const { data, error, reload } = useApi<AdminOverview>(`/v1/admin/overview?days=${days}`);

  return (
    <AdminPage
      title="ต้นทุน AI"
      sub="คำนวณจากโทเคนที่โมเดลรายงานในแต่ละครั้ง คูณราคาต่อโทเคนของโมเดลนั้น (ดูราคาได้ที่หน้าราคาและโมเดล)"
      action={<RangePicker days={days} onChange={setDays} />}
    >
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!data ? <Skeleton className="h-[520px]" /> : <Body o={data} />}
    </AdminPage>
  );
}

function Body({ o }: { o: AdminOverview }) {
  const r = o.usdThb;
  const c = o.cost;
  const paid = c.totalUsd - c.freeUsd;
  const tokensIn = c.byKind.reduce((s, k) => s + k.inputTokens, 0);
  const tokensOut = c.byKind.reduce((s, k) => s + k.outputTokens, 0);
  const share = (v: number) => (c.totalUsd > 0 ? `${Math.round((v / c.totalUsd) * 100)}%` : "0%");

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="ต้นทุนรวม" value={thb(c.totalUsd, r)} sub={`${usd(c.totalUsd)} · 1 USD = ${r} บาท`} />
        <Stat label="จากบัญชีที่หักเครดิต" value={thb(paid, r)} sub={`หักไป ${num(c.creditsCharged)} เครดิต`} />
        <Stat label="จากบัญชีทดลองใช้ฟรี" value={thb(c.freeUsd, r)} sub={`${share(c.freeUsd)} ของต้นทุนรวม`} />
        <Stat
          label="ต้นทุนเฉลี่ยต่องาน"
          value={o.traffic.aiRuns > 0 ? thb(c.totalUsd / o.traffic.aiRuns, r) : "-"}
          sub={`${num(o.traffic.aiRuns)} งาน · โทเคน ${compact(tokensIn)} เข้า / ${compact(tokensOut)} ออก`}
        />
      </div>

      <Panel title="ต้นทุนรายวัน" sub="แยกบัญชีที่หักเครดิตกับบัญชีทดลองใช้ฟรี">
        <DailyChart<AdminDay>
          rows={o.series}
          series={[
            { key: "paid", label: "บัญชีที่หักเครดิต", color: PAID },
            { key: "free", label: "บัญชีทดลองใช้ฟรี", color: TRIAL },
          ]}
          value={(d, k) => (k === "free" ? d.freeUsd : d.costUsd - d.freeUsd) * r}
          format={(v) => `฿${v.toLocaleString("th-TH", { maximumFractionDigits: 2 })}`}
          axisFormat={(v) => `฿${v.toLocaleString("th-TH", { maximumFractionDigits: v < 10 ? 1 : 0 })}`}
          label="กราฟต้นทุน AI รายวัน เป็นบาท"
        />
      </Panel>

      <Panel title="แยกตามประเภทงาน" sub="แต่ละขั้นที่ AI ทำ ตั้งแต่ดูคลิปจนถึงสร้างภาพ">
        {c.byKind.length === 0 ? (
          <p className="text-[14px] text-ink-2">ยังไม่มีการใช้ AI ในช่วงนี้</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[14px]">
              <thead className="text-left text-[12.5px] text-ink-2">
                <tr>
                  <th className="pb-2 font-medium">งาน</th>
                  <th className="pb-2 text-right font-medium">ครั้ง</th>
                  <th className="pb-2 text-right font-medium">โทเคนเข้า</th>
                  <th className="pb-2 text-right font-medium">โทเคนออก</th>
                  <th className="pb-2 text-right font-medium">เครดิตที่หัก</th>
                  <th className="w-[18%] px-3 pb-2 font-medium">
                    <span className="sr-only">สัดส่วน</span>
                  </th>
                  <th className="pb-2 text-right font-medium">ต้นทุน</th>
                  <th className="pb-2 text-right font-medium">ต่อครั้ง</th>
                </tr>
              </thead>
              <tbody>
                {c.byKind.map((k) => (
                  <tr key={k.kind} className="border-t border-line-2">
                    <td className="py-2 pr-2">
                      {kindLabel(k.kind)}
                      <span className="block font-mono text-[11.5px] text-ink-2">{k.kind}</span>
                    </td>
                    <td className="tnum py-2 text-right">{num(k.calls)}</td>
                    <td className="tnum py-2 text-right">{compact(k.inputTokens)}</td>
                    <td className="tnum py-2 text-right">{compact(k.outputTokens)}</td>
                    <td className="tnum py-2 text-right">{num(k.credits)}</td>
                    <td className="px-3 py-2">
                      <ShareBar value={k.costUsd} max={c.byKind[0].costUsd} label={`${share(k.costUsd)} ของต้นทุน`} />
                    </td>
                    <td className="tnum py-2 text-right font-semibold">
                      {thb(k.costUsd, r)}
                      <span className="block text-[12px] font-normal text-ink-2">{share(k.costUsd)}</span>
                    </td>
                    <td className="tnum py-2 text-right text-ink-2">{k.calls ? thb(k.costUsd / k.calls, r) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="แยกตามโมเดล">
          {c.byModel.length === 0 ? (
            <p className="text-[14px] text-ink-2">ยังไม่มีการใช้ AI ในช่วงนี้</p>
          ) : (
            <table className="w-full text-[14px]">
              <thead className="text-left text-[12.5px] text-ink-2">
                <tr>
                  <th className="pb-2 font-medium">โมเดล</th>
                  <th className="pb-2 text-right font-medium">ครั้ง</th>
                  <th className="pb-2 text-right font-medium">โทเคน เข้า / ออก</th>
                  <th className="pb-2 text-right font-medium">ต้นทุน</th>
                </tr>
              </thead>
              <tbody>
                {c.byModel.map((m) => (
                  <tr key={m.model} className="border-t border-line-2">
                    <td className="py-2 pr-2 font-mono text-[13px]">{m.model}</td>
                    <td className="tnum py-2 text-right">{num(m.calls)}</td>
                    <td className="tnum py-2 text-right text-ink-2">
                      {compact(m.inputTokens)} / {compact(m.outputTokens)}
                    </td>
                    <td className="tnum py-2 text-right font-semibold">{thb(m.costUsd, r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel
          title="ต้นทุนรายคน"
          sub="10 บัญชีที่ใช้มากที่สุดในช่วงนี้"
          action={
            <Link href={`/admin/users?days=${o.days}`} className="text-[14px] font-medium text-sky-deep hover:underline">
              ดูทุกบัญชี
            </Link>
          }
        >
          {c.topUsers.length === 0 ? (
            <p className="text-[14px] text-ink-2">ยังไม่มีการใช้ AI ในช่วงนี้</p>
          ) : (
            <table className="w-full text-[14px]">
              <thead className="text-left text-[12.5px] text-ink-2">
                <tr>
                  <th className="pb-2 font-medium">บัญชี</th>
                  <th className="pb-2 text-right font-medium">งาน</th>
                  <th className="pb-2 text-right font-medium">ต้นทุน</th>
                </tr>
              </thead>
              <tbody>
                {c.topUsers.map((u) => (
                  <tr key={u.id} className="border-t border-line-2">
                    <td className="max-w-0 py-2 pr-3">
                      <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
                        {u.name}
                      </Link>
                      {u.status !== "standard" && (
                        <span className="ml-2 align-middle">
                          <StatusBadge status={u.status} />
                        </span>
                      )}
                      <span className="block truncate text-[12.5px] text-ink-2">{u.email}</span>
                    </td>
                    <td className="tnum py-2 text-right">{num(u.runs)}</td>
                    <td className="tnum py-2 text-right font-semibold">
                      {thb(u.costUsd, r)}
                      <span className="block text-[12px] font-normal text-ink-2">{share(u.costUsd)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>

      <p className="text-[13px] text-ink-2">
        ต้นทุนนี้นับเฉพาะงานที่ AI ทำสำเร็จ งานที่ล้มเหลวกลางทางไม่ถูกบันทึก จึงอาจต่ำกว่าบิลจริงของ Google และ OpenAI เล็กน้อย ควรเทียบกับหน้า Billing ของผู้ให้บริการเป็นระยะ
      </p>
    </div>
  );
}
