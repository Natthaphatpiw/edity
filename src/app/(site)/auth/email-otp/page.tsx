import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "เข้าสู่ระบบด้วยรหัสทางอีเมล", robots: { index: false } };

export default function Page() {
  return <AuthPage path="email-otp" />;
}
