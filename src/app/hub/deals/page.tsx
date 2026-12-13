import type { Metadata } from "next";
import { HubDeals } from "@/components/deals/HubDeals";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "งานที่แบรนด์ส่งมา" };

export default function HubDealsPage() {
  return <HubDeals />;
}
