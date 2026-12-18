"use client";

import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import type { CreditEntry, CreditSummary, User } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { cn, thDate } from "@/lib/util/format";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card, CardHead, Pair } from "@/components/ui/Card";
import { LoadMore } from "@/components/ui/LoadMore";
import { ListSkeleton } from "@/components/home/Sections";
import { Problem } from "@/components/workspace/Modal";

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
  // a short first page, so the rest of the account page stays near
  const { data: hist, loading, error, reload: reloadHist, more } = usePages<CreditEntry>("/v1/credits/history", [], 8);
  const rows = hist?.items;
  const credits = sum?.credits ?? user.credits;
  const status = sum?.status ?? user.status;
  const t = sum?.typical;
  const clips = t && credits > 0 ? Math.floor(credits / t.clip) : 0;

  return (
    <section id="credits" className="grid scroll-mt-40 grid-cols-[minmax(0,1fr)] gap-4 short:scroll-mt-24 md:gap-5" aria-labelledby="credits-h">
      <Card tone="sky" as="div">
        <h2 id="credits-h" className="font-medium text-n-700">
          {status === "trial" ? "เครดิต" : "เครดิตคงเหลือ"}
        </h2>
        {status === "trial" ? (
          <>
            <p className="mt-1 text-3xl font-semibold">ทดลองใช้ฟรี</p>
            <p className="mt-2 text-n-700">บัญชีนี้ใช้ AI ได้โดยไม่หักเครดิต ประวัติบนหน้านี้บอกว่าแต่ละงานจะใช้กี่เครดิตถ้าคิดตามปกติ</p>
          </>
        ) : (
          <>
            <p className={cn("tnum mt-1 text-4xl font-semibold", credits <= 0 && "text-bad")}>{credits.toLocaleString("th-TH")}</p>
            <p className="mt-1.5 text-n-700">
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
            size="lg"
            className="mt-5 w-full"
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
        {status === "suspended" && SUPPORT_URL && (
          <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className={buttonClass("line", "lg", "mt-5 w-full")}>
            ติดต่อทีม Edity
          </a>
        )}
      </Card>

      <Card as="div">
        <CardHead as="h3" title="งานหนึ่งใช้กี่เครดิต" />
        <p className="mt-1.5 text-sm text-ink-2">เครดิตใช้เฉพาะตอนให้ AI ทำงาน คิดตามงานที่ทำสำเร็จ งานที่ไม่สำเร็จไม่คิด ตัดต่อเองใน Editor และเทมเพลตฟรีไม่ใช้เครดิต</p>
        {t && (
          <dl className="mt-3 divide-y divide-line-2">
            {(
              [
                ...(t.tiers
                  ? ([
                      [
                        user.plan === "pro" && sum?.proDiscountPct
                          ? `ตัดคลิป โหมดละเอียด (ลด ${sum.proDiscountPct}%)`
                          : "ตัดคลิป โหมดละเอียด",
                        t.tiers.pro.clip,
                      ],
                      ["ตัดคลิป โหมดสมดุล", t.tiers.balanced.clip],
                      ["ตัดตามคลิปต้นแบบ ละเอียด / สมดุล", `${t.tiers.pro.clipWithReference} / ${t.tiers.balanced.clipWithReference}`],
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
              <Pair key={label} name={label}>
                <span className="whitespace-nowrap">ราว {n}</span>
              </Pair>
            ))}
          </dl>
        )}
        <p className="mt-2 text-sm text-ink-2">ตัวเลขเป็นค่าโดยประมาณ คลิปยาวหรือคำสั่งละเอียดใช้มากกว่านี้ งานที่เริ่มแล้วจะทำจนจบแม้เครดิตจะหมดระหว่างทาง</p>
      </Card>

      <Card as="div">
        <CardHead
          as="h3"
          title={
            <>
              ประวัติการใช้ {!!hist?.total && <span className="tnum font-normal text-ink-2">{hist.total.toLocaleString("th-TH")}</span>}
            </>
          }
        />
        {loading && !rows ? (
          <ListSkeleton rows={2} />
        ) : error ? (
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <Problem className="min-w-0 flex-1 basis-60">โหลดประวัติไม่ได้ {error}</Problem>
            <Button variant="line" size="sm" onClick={reloadHist}>
              ลองอีกครั้ง
            </Button>
          </div>
        ) : rows?.length ? (
          <>
            <ol className="mt-2 divide-y divide-line-2">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{r.what === "grant" ? (r.note ?? WHAT.grant) : (WHAT[r.what] ?? WHAT.other)}</span>
                    <span className="tnum block text-sm text-ink-2">{thDate(r.at)}</span>
                  </span>
                  <span className={cn("tnum shrink-0 text-sm font-medium", r.credits > 0 ? "text-good" : r.free && "text-ink-2")}>
                    {r.free ? `ฟรี (ปกติ ${Math.abs(r.credits)})` : r.credits > 0 ? `+${r.credits}` : r.credits === 0 ? "น้อยกว่า 1" : r.credits}
                  </span>
                </li>
              ))}
            </ol>
            <LoadMore more={more} className="mt-3" />
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-2">ยังไม่มีรายการ ให้ AI ตัดคลิปแรกแล้วจะเห็นว่าใช้ไปกี่เครดิต</p>
        )}
      </Card>
    </section>
  );
}
