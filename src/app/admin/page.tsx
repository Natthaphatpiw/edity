import type { Metadata } from "next";
import { Overview } from "@/components/admin/Overview";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: { absolute: "ภาพรวม · ผู้ดูแลระบบ" } };

export default function Page() {
  return <Overview />;
}
