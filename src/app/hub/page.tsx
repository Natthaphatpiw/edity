import type { Metadata } from "next";
import { HubHome } from "@/components/hub/HubHome";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "Creator Hub" };

export default function HubPage() {
  return <HubHome />;
}
