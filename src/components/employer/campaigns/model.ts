import { FEES, type Campaign, type CampaignGoal, type CampaignMember, type UgcPackDef } from "@/lib/api/types";
import { EMPTY_BRIEF, readBrief, type StructuredBrief } from "@/lib/market/brief";

export interface CampaignDetail {
  campaign: Campaign;
  members: CampaignMember[];
  pack?: { id: string; packId: string; clipsTotal: number; clipsUsed: number };
}

/** what each goal means for the person hiring */
export const GOAL_HELP: Record<CampaignGoal, string> = {
  ugc_ads: "ได้ไฟล์คลิปไปใช้เอง ครีเอเตอร์ไม่ต้องโพสต์ลงช่อง",
  organic: "ครีเอเตอร์โพสต์ลงช่องของตัวเอง แล้วส่งลิงก์โพสต์ให้",
  affiliate: "ครีเอเตอร์โพสต์พร้อมปักตะกร้า ค่าคอมมิชชันตั้งใน TikTok Shop เอง",
  barter: "ให้สินค้าแทนค่าจ้าง จะเพิ่มเงินให้ด้วยก็ได้",
};

export const RIGHTS_LABEL: Record<number, string> = { 0: "ไม่ยิงแอด", 30: "30 วัน", 90: "90 วัน", 365: "1 ปี" };

/** the form; numbers stay strings so a field can be empty */
export interface CampaignDraft {
  title: string;
  goal: CampaignGoal;
  brandName: string;
  category: Campaign["category"];
  platforms: Campaign["platforms"];
  product: string;
  /** one selling point per line */
  points: string;
  /** one banned word or claim per line */
  banned: string;
  mustShow: string;
  lengthSec: string;
  extra: string;
  budget: string;
  wanted: string;
  days: string;
  evergreen: boolean;
  threeHooks: boolean;
  sparkAdsDays: number;
  editableHandoff: boolean;
  sendsProduct: boolean;
  agreementText: string;
  publish: boolean;
}

export const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 20);

export function draftOf(c: Campaign | undefined, defaults: Partial<CampaignDraft> = {}): CampaignDraft {
  const b: StructuredBrief = c ? readBrief(c.brief) : EMPTY_BRIEF;
  return {
    title: c?.title ?? "",
    goal: c?.goal ?? "ugc_ads",
    brandName: c?.brandName ?? "",
    category: c?.category ?? "beauty",
    platforms: c?.platforms ?? ["tiktok"],
    product: b.product || c?.productName || "",
    points: b.sellingPoints.join("\n"),
    banned: b.bannedClaims.join("\n"),
    mustShow: b.mustShow,
    lengthSec: b.lengthSec ? String(b.lengthSec) : "",
    extra: b.extra,
    budget: c ? String(c.budgetPerCreator) : "",
    wanted: String(c?.creatorsWanted ?? 3),
    days: String(c?.days ?? 7),
    evergreen: c?.evergreen ?? false,
    threeHooks: c?.threeHooks ?? false,
    sparkAdsDays: c?.sparkAdsDays ?? 0,
    editableHandoff: c?.editableHandoff ?? false,
    sendsProduct: c?.sendsProduct ?? false,
    agreementText: c?.agreementText ?? "",
    publish: true,
    ...defaults,
  };
}

const briefOfDraft = (d: CampaignDraft): StructuredBrief => ({
  product: d.product.trim(),
  sellingPoints: lines(d.points),
  bannedClaims: lines(d.banned),
  mustShow: d.mustShow.trim(),
  lengthSec: Number(d.lengthSec) || 0,
  extra: d.extra.trim(),
});

/** the body of POST /campaigns and PATCH /campaigns/:id */
export const bodyOf = (d: CampaignDraft) => ({
  title: d.title.trim(),
  goal: d.goal,
  ...(d.brandName.trim() ? { brandName: d.brandName.trim() } : {}),
  productName: d.product.trim(),
  category: d.category,
  platforms: d.platforms,
  brief: briefOfDraft(d),
  budgetPerCreator: Number(d.budget) || 0,
  creatorsWanted: Number(d.wanted) || 1,
  days: Number(d.days) || 7,
  evergreen: d.evergreen,
  threeHooks: d.threeHooks,
  sparkAdsDays: d.sparkAdsDays,
  editableHandoff: d.editableHandoff,
  sendsProduct: d.sendsProduct,
  agreementText: d.agreementText.trim(),
});

/** what the employer pays for one creator, the same sum the server makes */
export function costOf(price: number, handoff: boolean, feePct: number) {
  const base = price + (handoff ? FEES.editableHandoffThb : 0);
  const fee = Math.round((base * feePct) / 100);
  return { handoff: base - price, fee, total: base + fee };
}

export type DraftErrors = Partial<Record<"title" | "product" | "points" | "platforms" | "budget" | "wanted" | "days", string>>;

/** which step of the form a field is on */
export const STEP_OF: Record<keyof DraftErrors, number> = { title: 0, product: 0, platforms: 0, points: 1, budget: 2, wanted: 2, days: 2 };

export function checkDraft(d: CampaignDraft, max: number, pack?: UgcPackDef): DraftErrors {
  const e: DraftErrors = {};
  if (d.title.trim().length < 4) e.title = "ใส่ชื่อแคมเปญอย่างน้อย 4 ตัวอักษร";
  if (d.product.trim().length < 2) e.product = "ใส่ชื่อสินค้า";
  if (!d.platforms.length) e.platforms = "เลือกอย่างน้อย 1 ช่องทาง";
  if (!lines(d.points).length) e.points = "บอกจุดขายอย่างน้อย 1 ข้อ ครีเอเตอร์จะได้รู้ว่าต้องพูดอะไร";
  if (!pack) {
    const budget = Number(d.budget) || 0;
    if (d.goal !== "barter" && budget < 300) e.budget = "ค่าจ้างต่อคนอย่างน้อย 300 บาท";
    if (budget > 1_000_000) e.budget = "ค่าจ้างต่อคนไม่เกิน 1,000,000 บาท";
    const wanted = Number(d.wanted) || 0;
    if (wanted < 1) e.wanted = "ใส่จำนวนอย่างน้อย 1 คน";
    else if (wanted > max) e.wanted = `แพ็กเกจของคุณมีครีเอเตอร์ได้ไม่เกิน ${max} คนต่อแคมเปญ`;
  }
  const days = Number(d.days) || 0;
  if (days < 1 || days > 60) e.days = "ใส่จำนวนวันระหว่าง 1 ถึง 60";
  return e;
}
