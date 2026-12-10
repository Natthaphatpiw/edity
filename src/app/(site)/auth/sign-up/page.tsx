import type { Metadata } from "next";
import { AuthPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "สมัครสมาชิก", robots: { index: false } };

export default function Page() {
  return <AuthPage path="sign-up" />;
}
