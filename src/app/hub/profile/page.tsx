import type { Metadata } from "next";
import { ProfileForm } from "@/components/hub/ProfileForm";

// mounts only for a signed-in account (see WorkspaceShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "โปรไฟล์ครีเอเตอร์" };

export default function HubProfilePage() {
  return <ProfileForm />;
}
