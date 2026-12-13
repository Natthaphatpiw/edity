import type { Metadata } from "next";
import { MediaKitBuilder } from "@/components/hub/MediaKitBuilder";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "มีเดียคิท" };

export default function MediaKitPage() {
  return <MediaKitBuilder />;
}
