import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "ยืนยันอีเมล", robots: { index: false } };

export default function Page() {
  return <AuthPage path="verify-email" />;
}
