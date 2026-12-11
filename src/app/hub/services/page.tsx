import type { Metadata } from "next";
import { ServiceList } from "@/components/hub/Services";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "บริการที่ขาย" };

export default function HubServicesPage() {
  return <ServiceList />;
}
