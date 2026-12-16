import type { DuoName } from "@/components/ui/duo-data";

/**
 * The header menu. `also` lists paths that belong to an entry without sharing its address
 * (the employer area sits under hiring).
 */
export const NAV: { href: string; label: string; icon: DuoName; also?: string[] }[] = [
  { href: "/", label: "หน้าแรก", icon: "home" },
  { href: "/studio", label: "ตัดคลิป", icon: "scissors" },
  { href: "/images", label: "สร้างภาพ", icon: "image" },
  { href: "/templates", label: "เทมเพลต", icon: "templates" },
  { href: "/jobs", label: "งาน", icon: "megaphone" },
  { href: "/hire", label: "จ้างครีเอเตอร์", icon: "users", also: ["/employer"] },
  { href: "/hub", label: "งานของฉัน", icon: "briefcase" },
];

/** places the header menu has no room for on a desk; the small-screen menu and the account menu list them */
export const MORE: { href: string; label: string; icon: DuoName; side?: "employer" }[] = [
  { href: "/editor", label: "ตัดต่อเองใน Editor", icon: "sliders" },
  { href: "/employer", label: "พื้นที่นายจ้าง", icon: "store", side: "employer" },
];

const under = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
export const isActive = (path: string, n: { href: string; also?: string[] }) => under(path, n.href) || !!n.also?.some((a) => under(path, a));
