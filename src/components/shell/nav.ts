import { Clapperboard, LayoutTemplate, Megaphone, NotebookTabs, Sparkles, UsersRound, type LucideIcon } from "lucide-react";

/**
 * `apart` marks a link that leaves the site for a workspace with its own shell (Creator Hub):
 * the header draws a hairline before it, so it reads as a place to go rather than one more page.
 */
export const NAV: { href: string; label: string; short: string; icon: LucideIcon; apart?: boolean }[] = [
  { href: "/studio", label: "ตัดคลิป", short: "ตัดคลิป", icon: Clapperboard },
  { href: "/images", label: "สร้างภาพ AI", short: "ภาพ AI", icon: Sparkles },
  { href: "/templates", label: "เทมเพลต", short: "เทมเพลต", icon: LayoutTemplate },
  { href: "/hire", label: "จ้างครีเอเตอร์", short: "จ้าง", icon: UsersRound },
  { href: "/jobs", label: "งานจากแบรนด์", short: "งาน", icon: Megaphone },
  { href: "/hub", label: "Creator Hub", short: "Hub", icon: NotebookTabs, apart: true },
];

export const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);
