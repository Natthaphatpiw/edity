"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { AdminAction } from "@/lib/api/types";
import { AdminPage } from "./AdminShell";
import { ErrorLine, Skeleton, dateTime, describeAction } from "./ui";

/** every change an admin made to an account, newest first */
export function ActionLog() {
  const { data, error, reload } = useApi<{ items: AdminAction[] }>("/v1/admin/actions?limit=300");
  return (
    <AdminPage title="บันทึกการแก้ไข" sub="ทุกครั้งที่ผู้ดูแลเพิ่มเครดิต เปลี่ยนสถานะ หรือเปลี่ยนแพ็กเกจของผู้ใช้ (300 รายการล่าสุด)">
      {error && <ErrorLine error={error} onRetry={reload} />}
      {!data ? (
        <Skeleton className="h-[360px]" />
      ) : data.items.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-n-300 px-5 py-10 text-center text-[15px] text-ink-2">ยังไม่มีการแก้ไขจากผู้ดูแล</p>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border border-line-2 bg-white">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead className="bg-n-50 text-left text-[12.5px] text-ink-2">
              <tr>
                <th className="px-4 py-2.5 font-medium">เวลา</th>
                <th className="px-3 py-2.5 font-medium">บัญชี</th>
                <th className="px-3 py-2.5 font-medium">สิ่งที่เปลี่ยน</th>
                <th className="px-4 py-2.5 font-medium">โดย</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id} className="border-t border-line-2 align-top">
                  <td className="tnum whitespace-nowrap px-4 py-2.5 text-ink-2">{dateTime(a.at)}</td>
                  <td className="px-3 py-2.5">
                    {a.target ? (
                      <>
                        <Link href={`/admin/users/${a.target.id}`} className="font-medium hover:underline">
                          {a.target.name}
                        </Link>
                        <span className="block text-[12.5px] text-ink-2">{a.target.email}</span>
                      </>
                    ) : (
                      <span className="text-ink-2">บัญชีที่ถูกลบ</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">{describeAction(a)}</td>
                  <td className="px-4 py-2.5 text-ink-2">{a.admin?.name ?? "บัญชีที่ถูกลบ"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
