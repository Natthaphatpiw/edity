"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { AdminAction } from "@/lib/api/types";
import { AdminPage } from "./AdminShell";
import { ErrorLine, dateTime, describeAction } from "./ui";
import { Skeleton } from "@/components/ui/Skeleton";

/** what is done from a report may be about a sample profile, which has no account */
const ABOUT_REPORT = new Set(["report", "takedown", "restore", "report_chat"]);

/** every change an admin made to an account, newest first */
export function ActionLog() {
  const { data, error, reload } = useApi<{ items: AdminAction[] }>("/v1/admin/actions?limit=300");
  return (
    <AdminPage title="บันทึกการแก้ไข" sub="ทุกครั้งที่ผู้ดูแลเพิ่มเครดิต เปลี่ยนสถานะหรือแพ็กเกจ ตอบรายงานหรือนำเนื้อหาออก และทุกการตัดสินเรื่องเงิน (300 รายการล่าสุด)">
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!data ? (
        !error && <Skeleton className="h-[360px]" />
      ) : data.items.length === 0 ? (
        <p className="card text-base text-ink-2">ยังไม่มีการแก้ไขจากผู้ดูแล</p>
      ) : (
        <>
          {/* four columns need a wide page; a phone reads the same log as a list */}
          <ol className="card divide-y divide-line-2 !py-1.5 @3xl:hidden">
            {data.items.map((a) => (
              <li key={a.id} className="py-3 text-sm">
                <p className="break-words text-base">{describeAction(a)}</p>
                <p className="mt-0.5 text-ink-2">
                  {a.target ? (
                    <Link href={`/admin/users/${a.target.id}`} className="-my-3 inline-flex min-h-11 items-center font-medium text-ink underline decoration-n-300 underline-offset-4">
                      {a.target.name}
                    </Link>
                  ) : a.action === "royalty" ? (
                    "เจ้าของเทมเพลตหลายคน"
                  ) : ABOUT_REPORT.has(a.action) ? (
                    "โปรไฟล์ตัวอย่าง หรือบัญชีที่ถูกลบ"
                  ) : (
                    "บัญชีที่ถูกลบ"
                  )}
                </p>
                <p className="tnum mt-0.5 text-ink-2">
                  {dateTime(a.at)} โดย {a.admin?.name ?? "บัญชีที่ถูกลบ"}
                </p>
              </li>
            ))}
          </ol>
          <div className="card hidden !px-5 !py-2 @3xl:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-2 [&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-white">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">เวลา</th>
                  <th className="px-3 py-2.5 font-medium">บัญชี</th>
                  <th className="px-3 py-2.5 font-medium">สิ่งที่เปลี่ยน</th>
                  <th className="py-2.5 pl-3 font-medium">โดย</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id} className="border-t border-line-2 align-top">
                    <td className="tnum whitespace-nowrap py-2.5 pr-4 text-ink-2">{dateTime(a.at)}</td>
                    <td className="px-3 py-2.5">
                      {a.target ? (
                        <>
                          <Link href={`/admin/users/${a.target.id}`} className="font-medium hover:underline">
                            {a.target.name}
                          </Link>
                          <span className="block text-xs text-ink-2">{a.target.email}</span>
                        </>
                      ) : (
                        // a month's royalties belong to many people, so that row has no single account
                        <span className="text-ink-2">{a.action === "royalty" ? "เจ้าของเทมเพลตหลายคน" : ABOUT_REPORT.has(a.action) ? "โปรไฟล์ตัวอย่าง หรือบัญชีที่ถูกลบ" : "บัญชีที่ถูกลบ"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{describeAction(a)}</td>
                    <td className="py-2.5 pl-3 text-ink-2">{a.admin?.name ?? "บัญชีที่ถูกลบ"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminPage>
  );
}
