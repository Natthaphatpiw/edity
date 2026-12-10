import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "เข้าสู่ระบบ", robots: { index: false } };

export default function Page() {
  return <AuthPage path="sign-in" />;
}
