/** Words, numbers and the spreadsheet of the finance pages. No React in here. */
import type { CreatorTaxInfo, FinanceSummary, Payout, PlannerItem } from "@/lib/api/types";

export const DAY = 86_400_000;
export const money = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** YYYY-MM-DD in Thailand */
export const thaiDay = (iso: string | number) => new Date(new Date(iso).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
export const be = (year: number) => year + 543;

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
/** "2026-12-13" → "13 ธันวาคม 2569" */
export function longDate(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${be(y)}`;
}
export const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** the day a job's money counts on: the day it came in, or the day it is planned for */
export const dayOf = (it: PlannerItem) => (it.pay === "paid" && it.paidAt ? thaiDay(it.paidAt) : (it.date ?? thaiDay(it.createdAt)));
/** tax the client takes off, to the baht, rounded the same way as the year's totals */
export const whtOf = (amount: number, pct: number | undefined) => Math.round((amount * (pct ?? 0)) / 100);
/** days since the clip went up, for work that is still unpaid */
export const daysLate = (it: PlannerItem, now: number) => Math.max(0, Math.floor((now - Date.parse(it.postedAt ?? (it.date ? `${it.date}T00:00:00+07:00` : it.updatedAt))) / DAY));

/* ---------------- an amount in Thai words, as documents carry it ---------------- */
const DIGIT = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACE = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
function words(n: number, after = false): string {
  if (n >= 1_000_000) return `${words(Math.floor(n / 1_000_000))}ล้าน${n % 1_000_000 ? words(n % 1_000_000, true) : ""}`;
  const s = String(n);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]);
    const place = s.length - 1 - i;
    if (!d) continue;
    if (place === 1) out += d === 1 ? "สิบ" : d === 2 ? "ยี่สิบ" : `${DIGIT[d]}สิบ`;
    else if (place === 0 && d === 1 && (after || s.length > 1)) out += "เอ็ด";
    else out += DIGIT[d] + PLACE[place];
  }
  return out;
}
export const bahtText = (n: number) => (n > 0 ? `${words(Math.round(n))}บาทถ้วน` : "ศูนย์บาทถ้วน");

/* ---------------- documents ---------------- */
export type DocKind = "quotation" | "invoice" | "receipt";
export const DOC: Record<DocKind, { name: string; en: string; prefix: string }> = {
  quotation: { name: "ใบเสนอราคา", en: "Quotation", prefix: "QT" },
  invoice: { name: "ใบแจ้งหนี้", en: "Invoice", prefix: "IV" },
  receipt: { name: "ใบเสร็จรับเงิน", en: "Receipt", prefix: "RC" },
};
/** one number per job, shared by its three papers; the creator may type their own */
export const defaultDocNo = (it: PlannerItem) => `${String(be(Number(thaiDay(it.createdAt).slice(0, 4)))).slice(2)}${thaiDay(it.createdAt).slice(5, 7)}-${it.id.replace(/[^a-z0-9]/gi, "").slice(-5).toUpperCase()}`;

export function reminder(it: PlannerItem, days: number, end: "ครับ" | "ค่ะ", tax: CreatorTaxInfo) {
  const ask = end === "ค่ะ" ? "คะ" : "ครับ";
  const pay = [tax.promptPayId && `พร้อมเพย์ ${tax.promptPayId}`, tax.bankAccount && `${tax.bankName} ${tax.bankAccount}`.trim()].filter(Boolean).join(" หรือ ");
  const net = it.amount - whtOf(it.amount, it.whtPct);
  const open =
    days >= 30
      ? `สวัสดี${end} ขออนุญาตติดตามค่าจ้างงาน "${it.title}" ยอด ${net.toLocaleString("th-TH")} บาท ซึ่งลงคลิปไปแล้ว ${days} วัน${end}`
      : `สวัสดี${end} ขอสอบถามเรื่องค่าจ้างงาน "${it.title}" ยอด ${net.toLocaleString("th-TH")} บาท ที่ลงคลิปไปเมื่อ ${days} วันก่อน${end}`;
  const body = days >= 30 ? `รบกวนแจ้งวันที่จะโอนให้ทราบได้ไหม${ask} หากติดเอกสารส่วนไหน ส่งให้ใหม่ได้ทันที${end}` : `ไม่แน่ใจว่ารอบโอนเป็นวันไหน${ask} หากต้องการใบแจ้งหนี้หรือเอกสารเพิ่ม แจ้งได้เลย${end}`;
  return [open, body, ...(pay ? [`ช่องทางรับเงิน: ${pay}${tax.fullName ? ` ชื่อ ${tax.fullName}` : ""}`] : []), `ขอบคุณมาก${end}`].join("\n");
}

/* ---------------- the year as a spreadsheet ---------------- */
/** names come from outside (a brand can write to the creator), so a cell may never start a formula */
const cell = (v: string | number) => {
  // a 13-digit id would turn into 1.1E+12: written as text, the way Excel and Sheets both read
  if (typeof v === "string" && /^\d{13}$/.test(v)) return `"=""${v}"""`;
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${s.replace(/"/g, '""')}"`;
};

export const payoutYear = (p: Payout) => (p.status === "paid" && p.paidAt ? Number(thaiDay(p.paidAt).slice(0, 4)) : null);

/** money that came in during the year: a summary per payer, then every line. Opens in Excel with Thai intact (BOM). */
export function yearCsv(f: FinanceSummary): string {
  type Line = { day: string; payer: string; taxId: string; what: string; gross: number; pct: number | string; wht: number; doc: string };
  const lines: Line[] = [
    ...f.items
      .filter((it) => it.pay === "paid")
      .map((it) => ({ day: dayOf(it), payer: it.brand || "ไม่ระบุผู้จ่าย", taxId: it.clientTaxId ?? "", what: it.title, gross: it.amount, pct: it.whtPct ?? 0, wht: whtOf(it.amount, it.whtPct), doc: it.taxDocUrl ? "มีแล้ว" : it.whtPct ? "ยังไม่มี" : "" })),
    ...f.payouts
      .filter((p) => payoutYear(p) === f.year)
      .map((p) => ({ day: thaiDay(p.paidAt!), payer: "Edity", taxId: "", what: p.label, gross: p.netThb, pct: p.whtThb ? Math.round((p.whtThb / p.netThb) * 100) : 0, wht: p.whtThb, doc: p.whtThb ? "ขอจาก Edity" : "" })),
  ].sort((a, b) => a.payer.localeCompare(b.payer, "th") || a.day.localeCompare(b.day));

  const payers = new Map<string, { taxId: string; n: number; gross: number; wht: number; missing: number }>();
  for (const l of lines) {
    const p = payers.get(l.payer) ?? { taxId: "", n: 0, gross: 0, wht: 0, missing: 0 };
    payers.set(l.payer, { taxId: p.taxId || l.taxId, n: p.n + 1, gross: p.gross + l.gross, wht: p.wht + l.wht, missing: p.missing + (l.wht && l.doc !== "มีแล้ว" ? 1 : 0) });
  }
  const total = lines.reduce((s, l) => ({ gross: s.gross + l.gross, wht: s.wht + l.wht }), { gross: 0, wht: 0 });
  const id = (v: string) => (/^[\d\s-]+$/.test(v) ? v.replace(/\D/g, "") : v);
  const rows: (string | number)[][] = [
    [`สรุปรายได้ปีภาษี ${be(f.year)} จาก Edity`],
    ["เป็นสรุปจากรายการที่คุณบันทึก นับตามวันที่ได้รับเงิน ใช้ประกอบการยื่น ภ.ง.ด.90 ตรวจประเภทเงินได้และค่าใช้จ่ายกับนักบัญชีก่อนยื่น"],
    [],
    ["สรุปตามผู้จ่าย"],
    ["ผู้จ่าย", "เลขประจำตัวผู้เสียภาษี", "จำนวนงาน", "รายได้ก่อนหักภาษี", "ภาษีถูกหัก ณ ที่จ่าย", "รับสุทธิ", "ใบ 50 ทวิ ที่ยังขาด"],
    ...[...payers].map(([name, p]) => [name, id(p.taxId), p.n, p.gross, p.wht, p.gross - p.wht, p.missing]),
    ["รวม", "", lines.length, total.gross, total.wht, total.gross - total.wht, ""],
    [],
    ["รายการทั้งหมด"],
    ["วันที่ได้รับเงิน", "ผู้จ่าย", "เลขประจำตัวผู้เสียภาษี", "งาน", "รายได้ก่อนหักภาษี", "หัก ณ ที่จ่าย (%)", "ภาษีถูกหัก", "รับสุทธิ", "ใบ 50 ทวิ"],
    ...lines.map((l) => [l.day, l.payer, id(l.taxId), l.what, l.gross, l.pct, l.wht, l.gross - l.wht, l.doc]),
  ];
  return `${String.fromCharCode(0xfeff)}${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`;
}

export function saveText(text: string, name: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
