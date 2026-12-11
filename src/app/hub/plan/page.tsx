import type { Metadata } from "next";
import { PlanPage } from "@/components/hub/Plan";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "แพ็กเกจ" };

export default function HubPlanPage() {
  return <PlanPage />;
}
