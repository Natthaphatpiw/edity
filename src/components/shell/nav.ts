import { Clapperboard, LayoutTemplate, Megaphone, UsersRound, type LucideIcon } from "lucide-react";

export const NAV: { href: string; label: string; short: string; icon: LucideIcon }[] = [
  { href: "/studio", label: "ตัดคลิปด้วย AI", short: "ตัดคลิป", icon: Clapperboard },
  { href: "/templates", label: "เทมเพลต", short: "เทมเพลต", icon: LayoutTemplate },
  { href: "/hire", label: "จ้างครีเอเตอร์", short: "จ้าง", icon: UsersRound },
  { href: "/jobs", label: "งานจากแบรนด์", short: "งาน", icon: Megaphone },
];

export const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);
