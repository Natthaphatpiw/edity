import type { Metadata } from "next";
import { UserDetail } from "@/components/admin/UserDetail";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "บัญชีผู้ใช้" };

export default function Page() {
  return <UserDetail />;
}
