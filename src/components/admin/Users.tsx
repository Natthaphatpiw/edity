"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { AdminSettings, AdminUserRow } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { AdminPage } from "./AdminShell";
import { ErrorLine, PlanBadge, RangePicker, Skeleton, StatusBadge, ago, baht, num, thb, useDays } from "./ui";

const PAGE = 50;
const SORTS = [
  ["recent", "สมัครล่าสุด"],
  ["seen", "ใช้งานล่าสุด"],
  ["cost", "ต้นทุนในช่วงนี้"],
  ["costAll", "ต้นทุนทั้งหมด"],
  ["credits", "เครดิตคงเหลือ"],
] as const;
const STATUSES = [
  ["", "ทุกสถานะ"],
  ["standard", "หักเครดิต"],
  ["trial", "ทดลองใช้ฟรี"],
  ["suspended", "พักการใช้ AI"],
] as const;
const PLANS = [
  ["", "ทุกแพ็กเกจ"],
  ["free", "ฟรี"],
  ["pro", "Pro"],
] as const;

const select = "h-10 rounded-lg border border-line bg-white px-3 text-sm text-ink hover:border-n-400";

export function Users() {
  const [days, setDays] = useDays();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState("");
  const [sort, setSort] = useState("recent");
  const [offset, setOffset] = useState(0);

  // wait for a pause in typing before searching
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(typed.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [typed]);

  const params = new URLSearchParams({ days: String(days), sort, limit: String(PAGE), offset: String(offset) });
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (plan) params.set("plan", plan);
  const { data, error, loading, reload } = useApi<{ items: AdminUserRow[]; total: number }>(`/v1/admin/users?${params}`);
  const { data: settings } = useApi<AdminSettings>("/v1/admin/settings");
  const rate = settings?.usdThb ?? 34;

  return (
    <AdminPage title="ผู้ใช้" sub="ค้นหาบัญชี ดูต้นทุนที่แต่ละคนใช้ แล้วกดเข้าไปเพื่อเพิ่มเครดิต เปลี่ยนสถานะ หรือแพ็กเกจ" action={<RangePicker days={days} onChange={setDays} />}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">ค้นหาด้วยชื่อ อีเมล หรือรหัสบัญชี</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="ชื่อ อีเมล หรือรหัสบัญชี"
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm placeholder:text-ink-2/70 hover:border-n-400"
          />
        </label>
        <label>
          <span className="sr-only">สถานะ</span>
          <select className={select} value={status} onChange={(e) => (setStatus(e.target.value), setOffset(0))}>
            {STATUSES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">แพ็กเกจ</span>
          <select className={select} value={plan} onChange={(e) => (setPlan(e.target.value), setOffset(0))}>
            {PLANS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-2">
          เรียงตาม
          <select className={select} value={sort} onChange={(e) => (setSort(e.target.value), setOffset(0))}>
            {SORTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4">
        {error && <ErrorLine error={error} onRetry={reload} />}
        {!data ? (
          <Skeleton className="h-[420px]" />
        ) : data.items.length === 0 ? (
          <p className="border-y border-line-2 py-6 text-base text-ink-2">ไม่พบบัญชีที่ตรงกับที่ค้นหา ลองเปลี่ยนคำค้นหรือตัวกรอง</p>
        ) : (
          <>
            {/* eight columns need a wide page; below that each account is a short block with the same facts */}
            <ul className={cn("divide-y divide-line-2 border-y border-line-2 @4xl:hidden", loading && "opacity-60")}>
              {data.items.map((u) => (
                <li key={u.id} className="relative py-3.5 text-sm">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold">
                    <Link href={`/admin/users/${u.id}`} className="after:absolute after:inset-0">
                      {u.name}
                    </Link>
                    <StatusBadge status={u.status} />
                    {u.plan === "pro" && <PlanBadge plan={u.plan} />}
                    {u.isAdmin && <span className="text-sm font-normal text-ink-2">ผู้ดูแล</span>}
                  </p>
                  <p className="break-all text-ink-2">{u.email}</p>
                  <dl className="tnum mt-2 grid grid-cols-2 gap-x-5 gap-y-1 @lg:grid-cols-4">
                    {(
                      [
                        ["เครดิต", num(u.credits)],
                        [`ต้นทุน ${days} วัน`, u.costUsd > 0 ? thb(u.costUsd, rate) : "-"],
                        ["จ่ายมาแล้ว", u.paidThb ? baht(u.paidThb) : "-"],
                        ["ใช้งานล่าสุด", ago(u.lastSeen)],
                      ] as const
                    ).map(([k, v]) => (
                      <div key={k} className="min-w-0">
                        <dt className="text-xs text-ink-2">{k}</dt>
                        <dd className={cn("font-medium", k === "เครดิต" && u.credits <= 0 && u.status === "standard" && "text-bad")}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <div className={cn("hidden border-y border-line-2 @4xl:block", loading && "opacity-60")}>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink-2">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">บัญชี</th>
                    <th className="px-3 py-2.5 font-medium">สถานะ</th>
                    <th className="px-3 py-2.5 font-medium">แพ็กเกจ</th>
                    <th className="px-3 py-2.5 text-right font-medium">เครดิต</th>
                    <th className="px-3 py-2.5 text-right font-medium">ต้นทุน {days} วัน</th>
                    <th className="px-3 py-2.5 text-right font-medium">ต้นทุนทั้งหมด</th>
                    <th className="px-3 py-2.5 text-right font-medium">จ่ายมาแล้ว</th>
                    <th className="py-2.5 pl-3 font-medium">ใช้งานล่าสุด</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((u) => (
                    <tr key={u.id} className="border-t border-line-2 hover:bg-n-50">
                      <td className="max-w-[260px] py-2.5 pr-3">
                        <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
                          {u.name}
                        </Link>
                        {u.isAdmin && <span className="ml-2 rounded-full bg-n-100 px-2 py-0.5 text-xs text-ink-2">ผู้ดูแล</span>}
                        <span className="block truncate text-xs text-ink-2">
                          {u.email}, {u.role === "brand" ? "นายจ้าง" : "ครีเอเตอร์"}
                          {!u.emailVerified && ", ยังไม่ยืนยันอีเมล"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="px-3 py-2.5">
                        <PlanBadge plan={u.plan} />
                      </td>
                      <td className={cn("tnum px-3 py-2.5 text-right", u.credits <= 0 && u.status === "standard" && "text-bad")}>{num(u.credits)}</td>
                      <td className="tnum px-3 py-2.5 text-right font-semibold">{u.costUsd > 0 ? thb(u.costUsd, rate) : "-"}</td>
                      <td className="tnum px-3 py-2.5 text-right">{u.costAllUsd > 0 ? thb(u.costAllUsd, rate) : "-"}</td>
                      <td className="tnum px-3 py-2.5 text-right">{u.paidThb ? baht(u.paidThb) : "-"}</td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-ink-2">{ago(u.lastSeen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {data && data.total > PAGE && (
          <div className="mt-3 flex items-center justify-between text-sm text-ink-2">
            <span className="tnum">
              {num(offset + 1)} ถึง {num(Math.min(offset + PAGE, data.total))} จาก {num(data.total)} บัญชี
            </span>
            <span className="flex gap-2">
              <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))} className="min-h-10 rounded-full border border-line bg-white px-4 font-medium text-ink disabled:opacity-40">
                ก่อนหน้า
              </button>
              <button type="button" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)} className="min-h-10 rounded-full border border-line bg-white px-4 font-medium text-ink disabled:opacity-40">
                ถัดไป
              </button>
            </span>
          </div>
        )}
        {data && data.total <= PAGE && data.total > 0 && <p className="tnum mt-3 text-sm text-ink-2">{num(data.total)} บัญชี (ไม่รวมบัญชีตัวอย่าง)</p>}
      </div>
    </AdminPage>
  );
}
