"use client";

import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { PlanId, PlanState } from "@/lib/api/types";
import { fileSize } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

export function PlanPage() {
  const { data: plan, error, setData } = useApi<PlanState>("/v1/hub/plan");
  const refreshCredits = useSession((s) => s.refreshCredits);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const change = async (to: PlanId) => {
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      const out = await api<PlanState & { creditsAdded: number; credits: number }>("/v1/hub/plan", { method: "POST", body: { plan: to } });
      setData(out);
      setConfirm(false);
      setNote(to === "pro" ? `เปลี่ยนเป็น Pro แล้ว${out.creditsAdded ? ` ได้รับ ${out.creditsAdded} เครดิตของเดือนนี้` : ""}` : "กลับเป็นแพ็กเกจฟรีแล้ว");
      // the header shows the plan and the balance from the session
      const u = useSession.getState().user;
      if (u) useSession.setState({ user: { ...u, plan: out.plan, planUntil: out.until, credits: out.credits } });
      void refreshCredits();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "เปลี่ยนแพ็กเกจไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  if (error && !plan) return <Page narrow><p className="text-bad">{error}</p></Page>;
  if (!plan) return <Page narrow><div className="h-[50vh] animate-pulse rounded-[16px] bg-n-50" aria-busy /></Page>;

  const pro = plan.plans.pro;
  const isPro = plan.plan === "pro";
  const rows: [what: string, free: string | boolean, paid: string | boolean][] = [
    ["โปรไฟล์ครีเอเตอร์และบริการที่ขาย", true, true],
    ["ยื่นข้อเสนองานจากแบรนด์", true, true],
    ["แพลนเนอร์งานและรายรับ", true, true],
    ["ผลงานในโปรไฟล์แบบแปะลิงก์", true, true],
    ["คลังวิดีโอ เก็บไฟล์คลิปและโชว์ให้กดเล่นในโปรไฟล์", false, `${fileSize(pro.storageBytes)} ไฟล์ละไม่เกิน ${fileSize(pro.maxVideoBytes)}`],
    ["บันทึกคลิปที่ตัดใน Edity เข้าคลัง", false, true],
    ["เครดิต AI ที่ได้ทุกเดือน", "ไม่มี", `${pro.monthlyCredits} เครดิต`],
  ];
  const cell = (v: string | boolean) =>
    v === true ? (
      <Mark kind="tick" className="mx-auto h-[18px] w-[18px] text-good" />
    ) : v === false ? (
      <span className="text-n-400" aria-label="ไม่มี">
        –
      </span>
    ) : (
      v
    );

  return (
    <Page narrow>
      <PageHead title="แพ็กเกจ" sub="Creator Hub ใช้ได้ฟรี แพ็กเกจ Pro เพิ่มที่เก็บไฟล์วิดีโอและเครดิต AI รายเดือน" />

      <section aria-labelledby="now-h" className="mt-7 rounded-[18px] border border-line p-5 sm:p-6">
        <h2 id="now-h" className="text-[14px] font-semibold text-ink-2">
          แพ็กเกจของคุณตอนนี้
        </h2>
        <p className="mt-1 text-[1.5rem] font-bold leading-tight">{isPro ? "Pro" : "ฟรี"}</p>
        {isPro ? (
          <ul className="tnum mt-3 grid gap-1.5 text-[14.5px] text-ink-2">
            <li>{plan.until ? `ใช้ได้ถึง ${thDate(plan.until)}` : "ไม่มีวันหมดอายุ"}</li>
            {plan.nextCreditsAt && (
              <li>
                เครดิตรอบถัดไป {pro.monthlyCredits} เครดิต วันที่ {thDate(plan.nextCreditsAt)}
              </li>
            )}
            <li>
              คลังวิดีโอใช้ไป {fileSize(plan.storage.usedBytes)} จาก {fileSize(plan.storage.limitBytes)} ({plan.storage.videos} คลิป)
            </li>
          </ul>
        ) : (
          <p className="mt-2 text-[14.5px] text-ink-2">ใช้โปรไฟล์ บริการ ผลงานแบบลิงก์ และแพลนเนอร์ได้ครบ</p>
        )}
        {note && (
          <p role="status" className="mt-4 flex items-center gap-2 text-[14.5px]">
            <Mark kind="tick" className="h-[18px] w-[18px] text-good" /> {note}
          </p>
        )}
        {err && <p className="mt-4 text-[14.5px] text-bad">{err}</p>}
      </section>

      <section aria-labelledby="cmp-h" className="mt-10">
        <h2 id="cmp-h" className="text-[1.15rem] font-bold">
          ฟรีกับ Pro ต่างกันตรงไหน
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-[14.5px]">
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="py-2.5 pr-4 font-medium text-ink-2">
                  สิ่งที่ได้
                </th>
                <th scope="col" className={cn("w-[110px] px-3 py-2.5 text-center font-semibold", !isPro && "bg-n-50")}>
                  ฟรี
                </th>
                <th scope="col" className={cn("w-[190px] px-3 py-2.5 text-center font-semibold", isPro && "bg-n-50")}>
                  Pro
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([what, a, b]) => (
                <tr key={what} className="border-b border-line-2">
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    {what}
                  </th>
                  <td className={cn("px-3 py-3 text-center text-ink-2", !isPro && "bg-n-50")}>{cell(a)}</td>
                  <td className={cn("tnum px-3 py-3 text-center", isPro && "bg-n-50")}>{cell(b)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-3 pr-4 text-left font-semibold">
                  ราคา
                </th>
                <td className={cn("px-3 py-3 text-center font-semibold", !isPro && "bg-n-50")}>ฟรี</td>
                <td className={cn("tnum px-3 py-3 text-center font-semibold", isPro && "bg-n-50")}>{baht(pro.priceThb)} ต่อเดือน</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="act-h" className="mt-9">
        <h2 id="act-h" className="sr-only">
          เปลี่ยนแพ็กเกจ
        </h2>
        {plan.selfServe ? (
          isPro ? (
            confirm ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[14.5px]">กลับเป็นฟรี? คลิปในคลังยังดูได้ แต่อัปโหลดเพิ่มไม่ได้</span>
                <Button variant="danger" size="sm" disabled={busy} onClick={() => void change("free")}>
                  กลับเป็นฟรี
                </Button>
                <Button variant="quiet" size="sm" onClick={() => setConfirm(false)}>
                  ใช้ Pro ต่อ
                </Button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirm(true)} className="inline-flex min-h-10 items-center text-[14.5px] text-ink-2 underline underline-offset-4 hover:text-ink">
                ยกเลิก Pro แล้วกลับเป็นฟรี
              </button>
            )
          ) : (
            <div>
              <Button size="lg" disabled={busy} onClick={() => void change("pro")}>
                เปลี่ยนเป็น Pro
              </Button>
              <p className="mt-2 text-[13.5px] text-ink-2">ตอนนี้เป็นโหมดทดสอบ กดแล้วเปลี่ยนแพ็กเกจทันทีโดยไม่มีการตัดเงินจริง</p>
            </div>
          )
        ) : (
          <p className="max-w-[60ch] rounded-[14px] bg-n-50 px-4 py-3 text-[14.5px] text-ink-2">
            {isPro ? "ถ้าต้องการยกเลิกหรือต่ออายุ แจ้งทีมงาน Edity ได้เลย" : "ยังไม่เปิดรับชำระเงินออนไลน์ ระหว่างนี้ทีมงาน Edity เปิด Pro ให้ทีละบัญชี เมื่อเปิดชำระเงินแล้วจะสมัครได้จากหน้านี้"}
          </p>
        )}
      </section>

      <section aria-labelledby="cr-h" className="mt-12 border-t border-line-2 pt-7">
        <h2 id="cr-h" className="text-[15px] font-semibold">
          แพ็กเกจกับเครดิตเป็นคนละส่วนกัน
        </h2>
        <p className="mt-1.5 max-w-[64ch] text-[14.5px] leading-relaxed text-ink-2">
          เครดิตใช้จ่ายค่างาน AI เช่น ตัดคลิป สร้างภาพ หรือให้ AI หาครีเอเตอร์ เติมเมื่อไรก็ได้ ไม่ต้องใช้ Pro ส่วน Pro คือค่าที่เก็บวิดีโอรายเดือน และแถมเครดิตให้ทุกรอบ 30 วัน เครดิตที่ได้จาก Pro ใช้ได้เหมือนเครดิตที่เติมเอง{" "}
          <Link href="/account#credits" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
            ดูยอดและประวัติเครดิต
          </Link>
        </p>
      </section>
    </Page>
  );
}
