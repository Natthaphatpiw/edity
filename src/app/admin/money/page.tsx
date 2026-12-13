import type { Metadata } from "next";
import { Money } from "@/components/admin/money/Money";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "เงินเข้าและออก" };

export default function Page() {
  return <Money />;
}
