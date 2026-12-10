import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "เข้าสู่ระบบไม่สำเร็จ", robots: { index: false } };

export default function Page() {
  return <AuthPage path="error" />;
}
