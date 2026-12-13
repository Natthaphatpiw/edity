/**
 * The structured brief behind a job post or a campaign. The API stores it as a plain object
 * (strings, lists, numbers and booleans only), so every page reads and writes it through here.
 */
import type { CampaignGoal } from "@/lib/api/types";

export interface StructuredBrief {
  /** what is being reviewed */
  product: string;
  /** what the clip has to say */
  sellingPoints: string[];
  /** words and claims the clip must not use */
  bannedClaims: string[];
  /** what has to be seen on screen */
  mustShow: string;
  /** target length in seconds; 0 = up to the creator */
  lengthSec: number;
  /** anything else */
  extra: string;
}

export const EMPTY_BRIEF: StructuredBrief = { product: "", sellingPoints: [], bannedClaims: [], mustShow: "", lengthSec: 0, extra: "" };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()) : []);

/** whatever is stored (older posts may hold less), as a full brief */
export function readBrief(v: Record<string, unknown> | undefined | null): StructuredBrief {
  const b = v ?? {};
  return {
    product: text(b.product),
    sellingPoints: list(b.sellingPoints),
    bannedClaims: list(b.bannedClaims),
    mustShow: text(b.mustShow),
    lengthSec: typeof b.lengthSec === "number" && b.lengthSec > 0 ? Math.round(b.lengthSec) : 0,
    extra: text(b.extra),
  };
}

export const hasBrief = (b: StructuredBrief) => !!(b.product || b.sellingPoints.length || b.bannedClaims.length || b.mustShow || b.lengthSec || b.extra);

/** the brief as instructions for the AI that cuts the clip */
export function briefForAI(b: StructuredBrief, o: { goal?: CampaignGoal | string; body?: string } = {}): string {
  return [
    b.product && `สินค้า: ${b.product}`,
    b.sellingPoints.length && `จุดขายที่ต้องเน้น: ${b.sellingPoints.join(", ")}`,
    b.mustShow && `ต้องเห็นในคลิป: ${b.mustShow}`,
    b.bannedClaims.length && `ห้ามใช้คำหรือคำอ้างเหล่านี้ในข้อความบนจอ: ${b.bannedClaims.join(", ")}`,
    b.lengthSec && `ความยาวประมาณ ${b.lengthSec} วินาที`,
    o.goal === "affiliate" && "ปิดท้ายชวนกดตะกร้า",
    o.goal === "ugc_ads" && "ใช้ยิงแอด เปิดเรื่องให้แรงใน 3 วินาทีแรก",
    b.extra || o.body?.trim().slice(0, 600),
  ]
    .filter(Boolean)
    .join("\n");
}
