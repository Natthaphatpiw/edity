import type { Metadata } from "next";
import { Settings } from "@/components/admin/Settings";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "โมเดลและค่าระบบ" };

export default function Page() {
  return <Settings />;
}
