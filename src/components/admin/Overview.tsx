"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { AdminDay, AdminOverview } from "@/lib/api/types";
import { AdminPage } from "./AdminShell";
import { DailyChart } from "./DailyChart";
import { ErrorLine, Nothing, Panel, PanelLink, RangePicker, ShareBar, Stat, Stats, StatusBadge, TableBox, baht, bytes, kindLabel, num, thb, usd, useDays } from "./ui";
import { Skeleton } from "@/components/ui/Skeleton";

const PAID = "var(--viz-1)";
const TRIAL = "var(--viz-2)";
/** Supabase Free holds 500 MB of database; Pro includes 8 GB */
const DB_FREE = 500 * 1024 ** 2;

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "0%");

export function Overview() {
  const [days, setDays] = useDays();
  const { data, error, loading, reload } = useApi<AdminOverview>(`/v1/admin/overview?days=${days}`);

  return (
    <AdminPage
      title="ภาพรวมระบบ"
      sub={`ผู้ใช้ การเข้าชม รายได้ และต้นทุน AI ใน ${days} วันล่าสุด (นับตามวันเวลาไทย)`}
      action={<RangePicker days={days} onChange={setDays} />}
    >
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!data ? (
        !error && (
          <div className="grid gap-4 @4xl:grid-cols-2" aria-busy={loading}>
            <Skeleton className="h-[224px] @4xl:col-span-2" />
            <Skeleton className="h-[330px]" />
            <Skeleton className="h-[330px]" />
          </div>
        )
      ) : (
        <Body o={data} />
      )}
    </AdminPage>
  );
}

function Body({ o }: { o: AdminOverview }) {
  const r = o.usdThb;
  const paidUsd = o.cost.totalUsd - o.cost.freeUsd;
  const days = o.series;
  const left = o.income.totalThb - o.cost.totalUsd * r;
  const proRuns = o.cost.byTier.find((t) => t.tier === "pro")?.runs ?? 0;
  const balancedRuns = o.cost.byTier.find((t) => t.tier === "balanced")?.runs ?? 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Stats>
        <Stat label="ผู้ใช้ทั้งหมด" value={num(o.users.total)} sub={`ใหม่ ${num(o.users.newInRange)} คนในช่วงนี้, ยืนยันอีเมลแล้ว ${num(o.users.verified)}`} />
        <Stat label="ผู้ใช้ที่ใช้งาน 7 วันล่าสุด" value={num(o.users.active7d)} sub={`วันนี้ ${num(o.users.active1d)}, 30 วัน ${num(o.users.active30d)}`} />
        <Stat
          label="ผู้เข้าชมเว็บ"
          value={o.traffic.tracking ? num(o.traffic.visitors) : "ยังไม่มีข้อมูล"}
          sub={o.traffic.tracking ? `${num(o.traffic.views)} ครั้งที่เปิดหน้า, เข้าสู่ระบบ ${num(o.traffic.signedInVisitors)} คน` : "เริ่มนับหลังรัน migration และ deploy"}
        />
        <Stat label="เปิด Editor" value={num(o.traffic.editorOpens)} sub={`export เสร็จ ${num(o.traffic.exports)} คลิป, ใช้เทมเพลต ${num(o.traffic.templateUses)} ครั้ง`} />
        <Stat label="รายได้ที่บันทึก" value={baht(o.income.totalThb)} sub={`หลังหักต้นทุน AI ${baht(left, true)}`} />
        <Stat label="ต้นทุน AI" value={thb(o.cost.totalUsd, r)} sub={`${usd(o.cost.totalUsd)}, ทดลองใช้ฟรี ${pct(o.cost.freeUsd, o.cost.totalUsd)}`} />
        <Stat label="งาน AI (ครั้งที่สั่ง)" value={num(o.traffic.aiRuns)} sub={`โหมดโปร ${num(proRuns)}, สมดุล ${num(balancedRuns)}, เรียกโมเดล ${num(o.traffic.aiCalls)} ครั้ง`} />
        <Stat
          label="เครดิตที่หักไป"
          value={num(o.cost.creditsCharged)}
          sub={`เพิ่มให้ ${num(o.cost.creditsGranted)}, ${o.creditsPerUsd} เครดิตต่อ $1`}
        />
      </Stats>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-2">
        <Panel title="ต้นทุน AI รายวัน" sub={`รวม ${thb(o.cost.totalUsd, r)}, บัญชีที่จ่ายเครดิต ${thb(paidUsd, r)}`}>
          <DailyChart<AdminDay>
            rows={days}
            series={[
              { key: "paid", label: "บัญชีที่หักเครดิต", color: PAID },
              { key: "free", label: "บัญชีทดลองใช้ฟรี", color: TRIAL },
            ]}
            value={(d, k) => (k === "free" ? d.freeUsd : d.costUsd - d.freeUsd) * r}
            format={(v) => `฿${v.toLocaleString("th-TH", { maximumFractionDigits: 2 })}`}
            axisFormat={(v) => `฿${v.toLocaleString("th-TH", { maximumFractionDigits: v < 10 ? 1 : 0 })}`}
            label="กราฟต้นทุน AI รายวัน เป็นบาท"
          />
          <DayTable
            rows={days}
            cols={[
              ["ต้นทุน", (d) => thb(d.costUsd, r)],
              ["ทดลองใช้ฟรี", (d) => thb(d.freeUsd, r)],
              ["งาน AI", (d) => num(d.aiRuns)],
            ]}
          />
        </Panel>
        <Panel title="ผู้เข้าชมรายวัน" sub={o.traffic.tracking ? `${num(o.traffic.visitors)} คนในช่วงนี้ (นับเบราว์เซอร์ ไม่ซ้ำกันในแต่ละวัน)` : "ยังไม่มีการนับ"}>
          <DailyChart<AdminDay>
            rows={days}
            series={[{ key: "visitors", label: "ผู้เข้าชม", color: PAID }]}
            value={(d) => d.visitors}
            format={(v) => `${num(v)} คน`}
            axisFormat={(v) => num(v)}
            label="กราฟจำนวนผู้เข้าชมรายวัน"
          />
          <DayTable
            rows={days}
            cols={[
              ["ผู้เข้าชม", (d) => num(d.visitors)],
              ["เปิดหน้า", (d) => num(d.views)],
              ["สมัครใหม่", (d) => num(d.signups)],
              ["Export", (d) => num(d.exports)],
            ]}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel
          title="ใครใช้ต้นทุนมากที่สุด"
          sub="ต้นทุน AI จริงต่อบัญชีในช่วงนี้"
          action={<PanelLink href="/admin/costs">ดูต้นทุนทั้งหมด</PanelLink>}
        >
          {o.cost.topUsers.length === 0 ? (
            <Nothing>ยังไม่มีการใช้ AI ในช่วงนี้</Nothing>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-2">
                <tr>
                  <th className="pb-2 font-medium">บัญชี</th>
                  <th className="pb-2 text-right font-medium">งาน</th>
                  <th className="pb-2 text-right font-medium">ต้นทุน</th>
                </tr>
              </thead>
              <tbody>
                {o.cost.topUsers.map((u) => (
                  <tr key={u.id} className="border-t border-line-2">
                    <td className="py-2 pr-3">
                      <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
                        {u.name}
                      </Link>
                      <span className="ml-2 align-middle">{u.status !== "standard" && <StatusBadge status={u.status} />}</span>
                      <span className="block truncate text-xs text-ink-2">{u.email}</span>
                    </td>
                    <td className="tnum py-2 text-right">{num(u.runs)}</td>
                    <td className="tnum py-2 text-right font-semibold">{thb(u.costUsd, r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="ต้นทุนแยกตามประเภทงาน" sub="ส่วนที่ AI ทำในแต่ละขั้น">
          {o.cost.byKind.length === 0 ? (
            <Nothing>ยังไม่มีการใช้ AI ในช่วงนี้</Nothing>
          ) : (
            <ul className="grid grid-cols-1 gap-2.5">
              {o.cost.byKind.slice(0, 8).map((k) => (
                <li key={k.kind} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="truncate">{kindLabel(k.kind)}</span>
                  <ShareBar value={k.costUsd} max={o.cost.byKind[0].costUsd} label={`${kindLabel(k.kind)} ${pct(k.costUsd, o.cost.totalUsd)} ของต้นทุน`} />
                  <span className="tnum w-20 text-right font-semibold">{thb(k.costUsd, r)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="หน้าที่คนเปิดมากที่สุด" sub="ไม่รวมหน้าผู้ดูแลระบบ">
          {o.traffic.topPaths.length === 0 ? (
            <Nothing>ยังไม่มีการนับ</Nothing>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-2">
                <tr>
                  <th className="w-full pb-2 font-medium">หน้า</th>
                  <th className="whitespace-nowrap pb-2 pl-3 text-right font-medium">เปิด</th>
                  <th className="whitespace-nowrap pb-2 pl-3 text-right font-medium">ผู้เข้าชม</th>
                </tr>
              </thead>
              <tbody>
                {o.traffic.topPaths.map((p) => (
                  <tr key={p.path} className="border-t border-line-2">
                    <td className="max-w-0 truncate py-2 pr-3 font-mono text-sm" title={p.path}>
                      {p.path}
                    </td>
                    <td className="tnum py-2 text-right">{num(p.views)}</td>
                    <td className="tnum py-2 text-right">{num(p.visitors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="ผู้ใช้และพื้นที่เก็บข้อมูล">
          <dl className="grid gap-x-8 text-sm @lg:grid-cols-2">
            {(
              [
                ["หักเครดิตปกติ", `${num(o.users.byStatus.standard)} คน`],
                ["ทดลองใช้ฟรี", `${num(o.users.byStatus.trial)} คน`],
                ["พักการใช้ AI", `${num(o.users.byStatus.suspended)} คน`],
                ["แพ็กเกจ Pro", `${num(o.users.pro)} คน`],
                ["วิดีโอในคลัง", `${num(o.storage.videos)} ไฟล์, ${bytes(o.storage.videoBytes)}`],
                ["แถวในประวัติเครดิต", num(o.storage.ledgerRows)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 border-b border-line-2 py-2">
                <dt className="text-ink-2">{k}</dt>
                <dd className="tnum text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-2">ขนาดฐานข้อมูล</span>
              <span className="tnum font-semibold">
                {bytes(o.storage.dbBytes)} <span className="font-normal text-ink-2">จาก 500 MB ของ Supabase Free</span>
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-n-100" role="img" aria-label={`ใช้ไป ${pct(o.storage.dbBytes, DB_FREE)} ของ 500 MB`}>
              <div
                className={o.storage.dbBytes > DB_FREE * 0.8 ? "h-2 rounded-full bg-bad" : "h-2 rounded-full bg-(--viz-1)"}
                style={{ width: `${Math.min(100, Math.max(1, (o.storage.dbBytes / DB_FREE) * 100))}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-ink-2">แพ็กเกจ Pro ของ Supabase รวม 8 GB, ข้อมูลการเข้าชม {num(o.storage.eventRows)} แถว (เก็บ 400 วัน)</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/** the chart's numbers as a table, for reading exact values and for screen readers */
function DayTable({ rows, cols }: { rows: AdminDay[]; cols: [string, (d: AdminDay) => string][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="inline-flex min-h-10 cursor-pointer pointer-coarse:min-h-11 items-center text-ink-2 hover:text-ink">ดูเป็นตาราง</summary>
      <TableBox className="mt-1 max-h-64">
        <table className="w-full">
          <thead className="text-left text-xs text-ink-2">
            <tr>
              <th className="px-3 py-1.5 font-medium">วัน</th>
              {cols.map(([h]) => (
                <th key={h} className="px-3 py-1.5 text-right font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((d) => (
              <tr key={d.day} className="border-t border-line-2">
                <td className="tnum px-3 py-1.5">{new Date(`${d.day}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}</td>
                {cols.map(([h, f]) => (
                  <td key={h} className="tnum px-3 py-1.5 text-right">
                    {f(d)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableBox>
    </details>
  );
}
