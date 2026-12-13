import type { Metadata } from "next";
import { FinanceSuite } from "@/components/hub/FinanceSuite";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "การเงินและภาษี" };

export default function FinancePage() {
  return <FinanceSuite />;
}
