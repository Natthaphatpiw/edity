import type { Metadata } from "next";
import { Costs } from "@/components/admin/Costs";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "ต้นทุน AI" };

export default function Page() {
  return <Costs />;
}
