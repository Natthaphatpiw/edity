"use client";

/**
 * What the marks next to a creator mean, in plain words, and what to look at before hiring.
 * Everything here is read from the profile: nothing is guessed about the person.
 */
import { SCORE_MIN_ORDERS, type CreatorCard } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { topPlatform } from "@/components/market/CreatorCard";

const tag = "inline-flex min-h-6 items-center rounded-full border border-line px-2.5 text-[12.5px] leading-none text-ink-2";

/** short facts from work finished on Edity */
export function CreatorFacts({ c }: { c: CreatorCard }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {c.score !== undefined ? (
        <span className={tag}>
          คะแนนบน Edity <b className="tnum ml-1 font-semibold text-ink">{c.score}</b>
        </span>
      ) : (
        <span className={tag}>ใหม่บน Edity</span>
      )}
      {c.completedOrders > 0 && (
        <span className={tag}>
          จบงานแล้ว <b className="tnum mx-1 font-semibold text-ink">{c.completedOrders}</b> งาน
        </span>
      )}
      {c.boosted && <span className={tag}>โปรโมต</span>}
    </span>
  );
}

/** things worth checking before hiring this person, at most three */
export function checksOf(c: CreatorCard, budgetMax?: number): string[] {
  const out: string[] = [];
  const top = topPlatform(c);
  if (c.availability === "closed") out.push("ตอนนี้ปิดรับงานอยู่ ถามก่อนว่าเริ่มได้เมื่อไร");
  if (budgetMax && c.rateFrom > budgetMax) out.push(`ราคาเริ่มต้น ${baht(c.rateFrom)} สูงกว่างบที่ตั้งไว้`);
  if (top && top.followers >= 5000 && top.avgViews > 0 && top.avgViews / top.followers < 0.03)
    out.push(`ยอดดูเฉลี่ยราว ${((top.avgViews / top.followers) * 100).toFixed(1)}% ของผู้ติดตาม ขอดูสถิติย้อนหลัง 28 วันก่อนตกลงราคา`);
  if (top && !top.url) out.push("ยังไม่ได้ใส่ลิงก์ช่อง ขอลิงก์มาเปิดดูคลิปจริงก่อน");
  if (c.completedOrders === 0) out.push("ยังไม่เคยจบงานบน Edity ลองเริ่มจากงานเล็กหนึ่งคลิปก่อน");
  return out.slice(0, 3);
}

/** what the marks mean; closed until someone wants to know */
export function FactsHelp() {
  const rows: [string, string][] = [
    ["เข้ากับบรีฟ", "เทียบโปรไฟล์กับบรีฟของคุณ ไม่ได้บอกว่าใครเก่งกว่าใคร"],
    ["คะแนนบน Edity", "เต็ม 100 คิดจากรีวิวของผู้จ้าง การส่งร่างทันกำหนด และจำนวนงานที่จบบน Edity"],
    ["ใหม่บน Edity", `ยังไม่มีรีวิวหรือจบงานไม่ถึง ${SCORE_MIN_ORDERS} งาน จึงยังไม่มีคะแนน ไม่ได้แปลว่าทำงานไม่ดี`],
    ["โปรโมต", "ครีเอเตอร์จ่ายเพื่อให้โปรไฟล์ขึ้นก่อน ไม่มีผลกับคะแนน"],
    ["ผู้ติดตามและยอดดู", "ครีเอเตอร์กรอกเอง เปิดช่องจริงดูก่อนจ้างทุกครั้ง"],
  ];
  return (
    <details className="group text-[14px]">
      <summary className="inline-flex min-h-10 cursor-pointer items-center text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink">ป้ายและตัวเลขเหล่านี้หมายถึงอะไร</summary>
      <dl className="mt-1 grid gap-x-5 gap-y-2 rounded-[12px] bg-n-50 px-4 py-3.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-semibold">{k}</dt>
            <dd className="text-ink-2 max-sm:mb-1.5">{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
