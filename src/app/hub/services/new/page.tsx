import type { Metadata } from "next";
import { ServiceNew } from "@/components/hub/ServiceForm";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "ลงบริการใหม่" };

export default function HubServiceNewPage() {
  return <ServiceNew />;
}
