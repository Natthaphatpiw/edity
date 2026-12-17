/** Formatting helpers for Thai UI (money, follower counts, dates, durations). */
export const cn = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

export const baht = (n: number) => `฿${Math.round(n).toLocaleString("th-TH")}`;

/** 182000 → "182K", 1200000 → "1.2M" (the way TikTok shows counts) */
export function count(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, "")}K`;
  return String(n);
}

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** "9 ธ.ค." (adds the Buddhist year when it is not this year) */
export function thDate(iso: string, withTime = false) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const nowYear = new Date().getFullYear();
  let s = `${d.getDate()} ${TH_MONTHS[d.getMonth()]}`;
  if (d.getFullYear() !== nowYear) s += ` ${d.getFullYear() + 543}`;
  if (withTime) s += ` ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return s;
}

/** "อีก 2 วัน 4 ชม." / "เหลือ 35 นาที" */
export function timeLeft(iso: string, now: number) {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return "ครบกำหนดแล้ว";
  const h = Math.floor(ms / 3_600_000);
  if (h >= 24) return `อีก ${Math.floor(h / 24)} วัน${h % 24 ? ` ${h % 24} ชม.` : ""}`;
  if (h >= 1) return `อีก ${h} ชม.`;
  return `อีก ${Math.max(1, Math.floor(ms / 60_000))} นาที`;
}

export function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/** the letter that stands for a name: "แพรว" goes by พ, because the vowel written in front of it says nothing alone */
export function initialOf(name: string): string {
  const letters = Array.from(name.trim());
  return (letters.find((ch) => /[\p{L}\p{N}]/u.test(ch) && !/[เแโใไ]/.test(ch)) ?? letters[0] ?? "?").toUpperCase();
}
