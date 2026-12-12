import type { Metadata } from "next";
import { Revenue } from "@/components/admin/Revenue";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "รายได้และราคา" };

export default function Page() {
  return <Revenue />;
}
