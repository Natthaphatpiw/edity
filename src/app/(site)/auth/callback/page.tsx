import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "กำลังเข้าสู่ระบบ", robots: { index: false } };

export default function Page() {
  return <AuthPage path="callback" />;
}
