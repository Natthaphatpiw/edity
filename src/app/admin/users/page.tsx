import type { Metadata } from "next";
import { Users } from "@/components/admin/Users";

// mounts only for a signed-in admin (see AdminShell), so there is nothing to validate at prerender
export const instant = false;
export const metadata: Metadata = { title: "ผู้ใช้" };

export default function Page() {
  return <Users />;
}
