"use client";

/**
 * Words handed from one page to the next: a script or a client's brief for the studio's desk, and
 * a client's comments for น้อง Edity in the editor. Kept for this tab only and read once.
 */
import { api } from "@/lib/api/client";
import type { Order } from "@/lib/api/types";
import { briefForAI, readBrief } from "@/lib/market/brief";

export interface DeskBrief {
  /** what goes in the desk's text field */
  text: string;
  /** where it came from, shown above the desk */
  from: string;
  /** the job this clip is for: the finished clip goes back there */
  orderId?: string;
  /** the planner card this clip is for */
  plannerId?: string;
}

const DESK = "edity:studio-brief";
const CHAT = "edity:pending-ai-revision";

const put = (key: string, v: unknown) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: the next page simply starts empty */
  }
};
const take = (key: string): unknown => {
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const giveDesk = (b: DeskBrief) => put(DESK, b);
export function takeDesk(): DeskBrief | null {
  const v = take(DESK) as DeskBrief | null;
  return v && typeof v === "object" && typeof v.text === "string" ? v : null;
}

type OrderBrief = { title: string; body: string; goal: string; details: Record<string, unknown> };

/** the brief of a job as instructions for the studio; null when the order has none */
export async function orderDesk(orderId: string): Promise<DeskBrief | null> {
  const { order, brief } = await api<{ order: Order; brief?: OrderBrief | null }>(`/v1/market/orders/${encodeURIComponent(orderId)}?messages=1`);
  const text = brief ? briefForAI(readBrief(brief.details), { goal: brief.goal, body: brief.body }) : order.deliverables.join("\n");
  return { text: text || order.title, from: `บรีฟงาน "${order.title}"`, orderId: order.id };
}

/** fills the editor chat with a request; the creator reads it and sends it themself */
export const giveChat = (text: string) => put(CHAT, { text });
export function takeChat(): string {
  const v = take(CHAT) as { text?: unknown } | null;
  return v && typeof v.text === "string" ? v.text : "";
}
