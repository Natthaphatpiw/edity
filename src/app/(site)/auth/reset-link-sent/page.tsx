import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "ตรวจอีเมลของคุณ", robots: { index: false } };

export default function Page() {
  return <AuthPage path="reset-link-sent" />;
}
