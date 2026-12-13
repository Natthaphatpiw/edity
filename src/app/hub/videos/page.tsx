import type { Metadata } from "next";
import { VideoLibraryPage } from "@/components/hub/VideoLibraryPage";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "คลังวิดีโอ" };

export default function Page() {
  return <VideoLibraryPage />;
}
