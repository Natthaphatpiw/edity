import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน", robots: { index: false } };

export default function Page() {
  return <AuthPage path="forgot-password" />;
}
