import type { Metadata } from "next";
import { Reports } from "@/components/admin/Reports";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "รายงานจากผู้ใช้" };

export default function Page() {
  return <Reports />;
}
