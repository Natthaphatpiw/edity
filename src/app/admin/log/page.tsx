import type { Metadata } from "next";
import { ActionLog } from "@/components/admin/ActionLog";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "บันทึกการแก้ไข" };

export default function Page() {
  return <ActionLog />;
}
