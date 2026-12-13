"use client";

/** One A4 paper: quotation, invoice or receipt. The same markup is the preview and what prints. */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CreatorTaxInfo } from "@/lib/api/types";
import { promptPayPayload } from "@/lib/util/promptpay";
import { PromptPayQr } from "@/components/billing/CheckoutModal";
import { bahtText, DOC, longDate, money, type DocKind } from "./money";

export interface PaperData {
  kind: DocKind;
  no: string;
  /** YYYY-MM-DD */
  date: string;
  /** quotation: valid until · invoice: pay by */
  until?: string;
  from: CreatorTaxInfo;
  client: { name: string; taxId: string; address: string };
  title: string;
  detail: string;
  amount: number;
  /** withheld tax in percent; 0 leaves the line out */
  whtPct: number;
  wht: number;
}

export function Paper({ d }: { d: PaperData }) {
  const net = d.amount - d.wht;
  const doc = DOC[d.kind];
  const qr = d.kind === "invoice" ? promptPayPayload(d.from.promptPayId, net) : null;
  const bank = d.from.bankAccount ? `${d.from.bankName} ${d.from.bankAccount}`.trim() : "";
  return (
    <article className="bg-white text-[13.5px] leading-relaxed text-ink">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b-2 border-ink pb-4">
        <div>
          <p className="text-[1.5rem] font-bold leading-tight">{doc.name}</p>
          <p className="text-ink-2">{doc.en}</p>
        </div>
        <dl className="tnum grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
          <dt className="text-ink-2">เลขที่</dt>
          <dd className="font-semibold">{d.no}</dd>
          <dt className="text-ink-2">วันที่</dt>
          <dd>{longDate(d.date)}</dd>
          {d.until && (
            <>
              <dt className="text-ink-2">{d.kind === "quotation" ? "ยืนราคาถึง" : "กำหนดชำระ"}</dt>
              <dd>{longDate(d.until)}</dd>
            </>
          )}
        </dl>
      </header>

      <div className="grid gap-x-8 gap-y-4 pt-4 sm:grid-cols-2 print:grid-cols-2">
        <section>
          <p className="text-ink-2">{d.kind === "receipt" ? "ผู้รับเงิน" : "ผู้รับจ้าง"}</p>
          <p className="font-semibold">{d.from.fullName}</p>
          {d.from.address && <p>{d.from.address}</p>}
          {d.from.taxId && <p className="tnum">เลขประจำตัวผู้เสียภาษี {d.from.taxId}</p>}
        </section>
        <section>
          <p className="text-ink-2">{d.kind === "receipt" ? "ได้รับเงินจาก" : "ลูกค้า"}</p>
          <p className="font-semibold">{d.client.name}</p>
          {d.client.address && <p>{d.client.address}</p>}
          {d.client.taxId && <p className="tnum">เลขประจำตัวผู้เสียภาษี {d.client.taxId}</p>}
        </section>
      </div>

      <table className="mt-5 w-full border-collapse">
        <thead>
          <tr className="border-y border-n-400 text-left">
            <th scope="col" className="py-2 pr-4 font-semibold">
              รายการ
            </th>
            <th scope="col" className="w-[130px] py-2 text-right font-semibold">
              จำนวนเงิน (บาท)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-line align-top">
            <td className="py-3 pr-4">
              <p className="font-medium">{d.title}</p>
              {d.detail && <p className="whitespace-pre-line text-ink-2">{d.detail}</p>}
            </td>
            <td className="tnum py-3 text-right">{money(d.amount)}</td>
          </tr>
        </tbody>
      </table>
      <dl className="tnum ml-auto mt-3 grid w-full max-w-[320px] grid-cols-[1fr_auto] gap-y-1">
        {d.whtPct > 0 && (
          <>
            <dt>ค่าจ้าง</dt>
            <dd className="text-right">{money(d.amount)}</dd>
            <dt>หักภาษี ณ ที่จ่าย {d.whtPct}%</dt>
            <dd className="text-right">-{money(d.wht)}</dd>
          </>
        )}
        <dt className="border-t border-n-400 pt-1.5 text-[15px] font-bold">{d.kind === "receipt" ? "รับเงินสุทธิ" : "ยอดที่ต้องชำระ"}</dt>
        <dd className="border-t border-n-400 pl-6 pt-1.5 text-right text-[15px] font-bold">{money(net)}</dd>
      </dl>
      <p className="mt-1 text-right text-ink-2">({bahtText(net)})</p>

      {d.kind === "invoice" && (qr || bank) && (
        <section className="mt-6 flex items-center gap-5 border-t border-line pt-4 [break-inside:avoid]">
          {qr && <PromptPayQr payload={qr} className="w-[128px] shrink-0 border border-line" />}
          <div className="min-w-0">
            <p className="font-semibold">ช่องทางชำระเงิน</p>
            {qr && (
              <p className="tnum">
                สแกน QR พร้อมเพย์ {d.from.promptPayId} ยอด {money(net)} บาท
              </p>
            )}
            {bank && <p className="tnum">{bank}</p>}
            <p>ชื่อบัญชี {d.from.fullName}</p>
          </div>
        </section>
      )}

      <div className="mt-12 grid grid-cols-2 gap-8 text-center [break-inside:avoid]">
        {(d.kind === "quotation" ? ["ผู้เสนอราคา", "ผู้อนุมัติ"] : d.kind === "invoice" ? ["ผู้วางบิล", "ผู้รับเอกสาร"] : ["ผู้จ่ายเงิน", "ผู้รับเงิน"]).map((who) => (
          <div key={who}>
            <p className="border-t border-dotted border-n-500 pt-1.5">{who}</p>
            <p className="text-ink-2">วันที่ ____ / ____ / ______</p>
          </div>
        ))}
      </div>
      <p className="mt-8 text-[12px] text-ink-2">เอกสารนี้ไม่ใช่ใบกำกับภาษี</p>
    </article>
  );
}

/**
 * The paper once more, straight under <body>, shown only to the printer: everything else on the
 * page is taken out, so the print (or "save as PDF") holds the document and nothing around it.
 * Only mounted from an open window, so there is always a document to attach to.
 */
export function PrintOnly({ children }: { children: ReactNode }) {
  return createPortal(
    <div id="edity-paper">
      <style>{`
        #edity-paper { display: none; }
        @media print {
          @page { size: A4; margin: 16mm 15mm; }
          html, body { background: #fff !important; overflow: visible !important; height: auto !important; }
          body > *:not(#edity-paper) { display: none !important; }
          #edity-paper { display: block; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>
      {children}
    </div>,
    document.body,
  );
}
