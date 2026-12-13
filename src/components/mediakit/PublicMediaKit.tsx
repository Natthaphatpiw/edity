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
import { InquiryForm } from "./InquiryForm";
import { KitPage } from "./KitPage";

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
      <main className="mx-auto grid min-h-dvh max-w-[440px] content-center px-5 text-center">
        {error ? (
          <>
            <h1 className="text-[1.5rem] font-bold">เปิดหน้านี้ไม่ได้</h1>
            <p className="mt-2 text-[15.5px] text-ink-2">{error} ลองตรวจลิงก์อีกครั้ง หรือหน้านี้อาจยังไม่เปิดให้คนอื่นดู</p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="line" onClick={reload}>
                ลองอีกครั้ง
              </Button>
              <ButtonLink href="/hire">ดูครีเอเตอร์คนอื่น</ButtonLink>
            </div>
          </>
        ) : (
          <p role="status" className="text-ink-2">
            กำลังเปิดหน้า…
          </p>
        )}
      </main>
    );

  return (
    <main>
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm; }
          /* on paper every theme is black on white */
          .kit-page { --k-bg: #fff !important; --k-ink: #16191d !important; --k-soft: #525c67 !important; --k-line: #cfd8e0 !important; --k-fill: #fff !important; }
        }
      `}</style>
      <KitPage
        kit={kit}
        onInquire={() => setAsking(true)}
        onClip={(id) => count("clip", id)}
        onRates={() => count("ratecard")}
        tools={
          <button type="button" onClick={() => window.print()} className="inline-flex min-h-10 items-center gap-1.5 text-[14px] text-(--k-soft) hover:text-(--k-ink)">
            <Printer size={16} /> บันทึกเป็น PDF
          </button>
        }
      />
      {asking && <InquiryForm handle={handle} name={kit.creator.name} onClose={() => setAsking(false)} />}
    </main>
  );
}
