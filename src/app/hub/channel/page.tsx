import type { Metadata } from "next";
import { Channel } from "@/components/hub/channel/Channel";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "สถิติช่อง TikTok" };

export default function ChannelPage() {
  return <Channel />;
}
