import type { Metadata } from "next";
import { Portfolio } from "@/components/hub/Portfolio";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "ผลงานและคลังวิดีโอ" };

export default function HubPortfolioPage() {
  return <Portfolio />;
}
