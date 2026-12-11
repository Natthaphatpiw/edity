import type { Metadata } from "next";
import { Planner } from "@/components/hub/planner/Planner";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "แพลนเนอร์" };

export default function PlannerPage() {
  return <Planner />;
}
