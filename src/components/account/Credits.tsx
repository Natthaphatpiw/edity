"use client";

import { useApi } from "@/lib/api/hooks";
import type { CreditEntry, CreditSummary, User } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { cn, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { ListSkeleton } from "@/components/home/Sections";

const WHAT: Record<string, string> = {
  clip: "ให้ AI ตัดคลิป",
  template: "ให้ AI วางเทมเพลต",
  revise: "ขอแก้คลิป",
  image: "รูปประกอบ",
  style: "อ่านสไตล์จากคลิปตัวอย่าง",
  match: "ให้ AI หาครีเอเตอร์",
  script: "เขียนบทและช่วงเปิดคลิป",
  hooks: "ทำช่วงเปิด 3 แบบ",
  lemon8: "แปลงเป็นโพสต์ Lemon8",
  writing: "ช่วยร่างข้อความ",
  grant: "ได้รับเครดิต",
  other: "งาน AI",
};

/** a LINE or mail link for questions about an account */
const SUPPORT_URL = process.env.NEXT_PUBLIC_SUPPORT_URL;

export function CreditsSection({ user }: { user: User }) {
  const { data: sum, reload: reloadSum } = useApi<CreditSummary>("/v1/credits");
  const openCheckout = useCheckout((s) => s.openCheckout);
  const { data: hist, loading, error, reload: reloadHist } = useApi<{ entries: CreditEntry[] }>("/v1/credits/history");
  const rows = hist?.entries;
  const credits = sum?.credits ?? user.credits;
  const status = sum?.status ?? user.status;
  const t = sum?.typical;
  const clips = t && credits > 0 ? Math.floor(credits / t.clip) : 0;

  return (
    <section id="credits" className="scroll-mt-32 pt-10" aria-labelledby="credits-h">
      <h2 id="credits-h" className="text-[1.5rem] font-bold leading-tight">
        เครดิต
      </h2>
      <p className="mt-1 max-w-[62ch] text-ink-2">
        เครดิตใช้เฉพาะตอนให้ AI ทำงาน คิดตามงานที่ทำสำเร็จ งานที่ไม่สำเร็จไม่คิด ตัดต่อเองใน Editor และเทมเพลตฟรีไม่ใช้เครดิต
      </p>

      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          {status === "trial" ? (
            <>
              <p className="text-[2.25rem] font-bold leading-none">ทดลองใช้ฟรี</p>
              <p className="mt-3 max-w-[40ch] text-[15px] text-ink-2">บัญชีนี้ใช้ AI ได้โดยไม่หักเครดิต ประวัติด้านข้างบอกว่าแต่ละงานจะใช้กี่เครดิตถ้าคิดตามปกติ</p>
            </>
          ) : (
            <>
              <p className="flex items-baseline gap-2">
                <span className={cn("tnum text-[2.75rem] font-bold leading-none", credits <= 0 && "text-bad")}>{credits.toLocaleString("th-TH")}</span>
                <span className="text-[15px] font-medium text-ink-2">เครดิตคงเหลือ</span>
              </p>
              <p className="mt-3 max-w-[40ch] text-[15px] text-ink-2">
                {status === "suspended"
                  ? "บัญชีนี้ถูกพักการใช้ AI ไว้ ติดต่อทีม Edity เพื่อเปิดใช้อีกครั้ง"
                  : credits <= 0
                    ? "เครดิตหมดแล้ว เติมเครดิตเพื่อให้ AI ทำงานต่อ"
                    : clips > 0
                      ? `พอให้ AI ตัดคลิปได้อีกราว ${clips} คลิป`
                      : "เหลือพอสำหรับงานเล็ก เช่น ขอแก้คลิปหรือทำรูปประกอบ"}
              </p>
            </>
          )}

          {status !== "trial" && status !== "suspended" && (
            <Button
              variant={credits <= 0 ? "ink" : "line"}
              className="mt-5"
              onClick={() =>
                openCheckout({
                  kind: "credits",
                  onSuccess: () => {
                    reloadSum();
                    reloadHist();
                  },
                })
              }
            >
              เติมเครดิต
            </Button>
          )}

          {t && (
            <dl className="mt-7 max-w-[360px] divide-y divide-line-2 border-y border-line-2 text-[14px]">
              {(
                [
                  ...(t.tiers
                    ? ([
                        [
                          user.plan === "pro" && sum?.proDiscountPct
                            ? `ตัดคลิป (ละเอียดระดับโปร · ลด ${sum.proDiscountPct}%)`
                            : "ตัดคลิป (โหมดละเอียดระดับโปร)",
                          t.tiers.pro.clip,
                        ],
                        ["ตัดคลิป (โหมดสมดุล · ประหยัด)", t.tiers.balanced.clip],
                        ["ตัดตามคลิปต้นแบบ (โปร / สมดุล)", `${t.tiers.pro.clipWithReference} / ${t.tiers.balanced.clipWithReference}`],
                      ] as const)
                    : ([
                        ["ให้ AI ตัดคลิปหนึ่งคลิป", t.clip],
                        ["ตัดตามคลิปต้นแบบ", t.clipWithReference],
                      ] as const)),
                  ["ให้ AI วางเทมเพลต", t.template],
                  ["รูปประกอบที่ AI วาด หนึ่งรูป", t.image],
                  ["ขอแก้คลิป หนึ่งครั้ง", t.revise],
                ] as const
              ).map(([label, n]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="text-ink-2">{label}</dt>
                  <dd className="tnum shrink-0 font-medium">ราว {n}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-3 max-w-[40ch] text-[13px] text-ink-2">ตัวเลขเป็นค่าโดยประมาณ คลิปยาวหรือคำสั่งละเอียดใช้มากกว่านี้ งานที่เริ่มแล้วจะทำจนจบแม้เครดิตจะหมดระหว่างทาง</p>

          {status === "suspended" && SUPPORT_URL && (
            <p className="mt-6 text-[14px]">
              <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center font-semibold text-ink underline underline-offset-4 hover:text-sky-deep">
                ติดต่อทีม Edity
              </a>
            </p>
          )}
        </div>

        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold">ประวัติการใช้</h3>
          {loading && !rows ? (
            <div className="mt-4">
              <ListSkeleton rows={2} />
            </div>
          ) : error ? (
            <p className="mt-3 text-[14px] text-bad">{error}</p>
          ) : rows?.length ? (
            <ol className="mt-2 divide-y divide-line-2">
              {rows.map((r) => (
                <li key={r.id} className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-baseline gap-3 py-2.5 text-[14px]">
                  <span className="tnum text-muted">{thDate(r.at)}</span>
                  <span className="min-w-0 truncate">{r.what === "grant" ? (r.note ?? WHAT.grant) : (WHAT[r.what] ?? WHAT.other)}</span>
                  <span className={cn("tnum shrink-0 font-medium", r.credits > 0 ? "text-good" : r.free && "text-ink-2")}>
                    {r.free ? `ฟรี (ปกติ ${Math.abs(r.credits)})` : r.credits > 0 ? `+${r.credits}` : r.credits === 0 ? "น้อยกว่า 1" : r.credits}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-[14px] text-ink-2">ยังไม่มีรายการ ให้ AI ตัดคลิปแรกแล้วจะเห็นว่าใช้ไปกี่เครดิต</p>
          )}
        </div>
      </div>
    </section>
  );
}
