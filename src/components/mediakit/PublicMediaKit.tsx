"use client";

/**
 * /m/<handle> in the browser. The server already sent the page; this counts the visit, opens the
 * form and prints. When the server had nothing (a draft, or the API was slow), it asks again from
 * here, where the owner's own session can open their draft.
 */
import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { PublicMediaKit as Kit } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { IconTile } from "@/components/ui/Card";
import { SkyTop } from "@/components/ui/SkyTop";
import { InquiryForm } from "./InquiryForm";
import { KitPage } from "./KitPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/util/format";

export function PublicMediaKit({ handle, initial }: { handle: string; initial: Kit | null }) {
  const path = `/v1/mediakit/${encodeURIComponent(handle)}`;
  const { data, error, reload } = useApi<Kit>(initial ? null : path);
  const [asking, setAsking] = useState(false);
  const kit = initial ?? data;

  // counting never gets in the visitor's way: a failed count is dropped
  const count = (action: "view" | "ratecard" | "clip", targetId?: string) => void api(`${path}/event`, { body: { action, targetId } }).catch(() => undefined);
  const counted = useRef(false);
  useEffect(() => {
    if (!kit || counted.current) return;
    counted.current = true;
    void api(`${path}/event`, { body: { action: "view" } }).catch(() => undefined);
  }, [kit, path]);

  if (!kit)
    return (
      <main className={cn("relative isolate grid min-h-dvh px-4 py-10", error && "content-center")}>
        <SkyTop />
        {error ? (
          <div className="card mx-auto flex w-full max-w-[480px] flex-col items-center !py-9 text-center">
            <IconTile name="link" size={56} />
            <h1 className="mt-4 text-2xl font-semibold">เปิดหน้านี้ไม่ได้</h1>
            <p className="mt-1 text-base text-ink-2">{error} ลองตรวจลิงก์อีกครั้ง หรือหน้านี้อาจยังไม่เปิดให้คนอื่นดู</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button variant="line" onClick={reload}>
                ลองอีกครั้ง
              </Button>
              <ButtonLink href="/hire">ดูครีเอเตอร์คนอื่น</ButtonLink>
            </div>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-[1160px] self-start grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-5" aria-busy="true" aria-label="กำลังเปิดหน้า">
            <Skeleton className="h-80 rounded-3xl" />
            <Skeleton className="h-[60vh] rounded-3xl" />
          </div>
        )}
      </main>
    );

  return (
    <main>
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm; }
          /* on paper every theme is black on white */
          .kit-page { --k-bg: #fff !important; --k-ink: #16191d !important; --k-soft: #525c67 !important; --k-line: #cfd8e0 !important; --k-fill: #fff !important; --k-plate: #f2f5f8 !important; }
        }
      `}</style>
      <KitPage
        kit={kit}
        onInquire={() => setAsking(true)}
        onClip={(id) => count("clip", id)}
        onRates={() => count("ratecard")}
        tools={
          <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-(--k-line) bg-(--k-fill) px-4 text-sm font-medium transition-colors hover:bg-(--k-plate)">
            <Printer size={16} aria-hidden /> บันทึกเป็น PDF
          </button>
        }
      />
      {asking && <InquiryForm handle={handle} name={kit.creator.name} onClose={() => setAsking(false)} />}
    </main>
  );
}
