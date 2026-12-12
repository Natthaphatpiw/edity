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

const select = "h-10 rounded-[10px] border border-line bg-white px-3 text-[14px] text-ink hover:border-n-400";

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
            className="h-10 w-full rounded-[10px] border border-line bg-white pl-9 pr-3 text-[14px] placeholder:text-ink-2/70 hover:border-n-400"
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
        <label className="flex items-center gap-2 text-[14px] text-ink-2">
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
          <p className="rounded-[14px] border border-dashed border-n-300 px-5 py-10 text-center text-[15px] text-ink-2">ไม่พบบัญชีที่ตรงกับที่ค้นหา</p>
        ) : (
          <div className={cn("overflow-x-auto rounded-[14px] border border-line-2 bg-white", loading && "opacity-60")}>
            <table className="w-full min-w-[940px] text-[14px]">
              <thead className="bg-n-50 text-left text-[12.5px] text-ink-2">
                <tr>
                  <th className="px-4 py-2.5 font-medium">บัญชี</th>
                  <th className="px-3 py-2.5 font-medium">สถานะ</th>
                  <th className="px-3 py-2.5 font-medium">แพ็กเกจ</th>
                  <th className="px-3 py-2.5 text-right font-medium">เครดิต</th>
                  <th className="px-3 py-2.5 text-right font-medium">ต้นทุน {days} วัน</th>
                  <th className="px-3 py-2.5 text-right font-medium">ต้นทุนทั้งหมด</th>
                  <th className="px-3 py-2.5 text-right font-medium">จ่ายมาแล้ว</th>
                  <th className="px-4 py-2.5 font-medium">ใช้งานล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id} className="border-t border-line-2 hover:bg-n-50">
                    <td className="max-w-[300px] px-4 py-2.5">
                      <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
                        {u.name}
                      </Link>
                      {u.isAdmin && <span className="ml-2 rounded-full bg-n-100 px-2 py-0.5 text-[11.5px] text-ink-2">ผู้ดูแล</span>}
                      <span className="block truncate text-[12.5px] text-ink-2">
                        {u.email} · {u.role === "brand" ? "นายจ้าง" : "ครีเอเตอร์"}
                        {!u.emailVerified && " · ยังไม่ยืนยันอีเมล"}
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
                    <td className="whitespace-nowrap px-4 py-2.5 text-ink-2">{ago(u.lastSeen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > PAGE && (
          <div className="mt-3 flex items-center justify-between text-[14px] text-ink-2">
            <span className="tnum">
              {num(offset + 1)}–{num(Math.min(offset + PAGE, data.total))} จาก {num(data.total)} บัญชี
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
        {data && data.total <= PAGE && data.total > 0 && <p className="tnum mt-3 text-[13.5px] text-ink-2">{num(data.total)} บัญชี (ไม่รวมบัญชีตัวอย่าง)</p>}
      </div>
    </AdminPage>
  );
}
