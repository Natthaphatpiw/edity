import type { Metadata } from "next";
import { SettingsPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "ความปลอดภัยของบัญชี", robots: { index: false } };

export default function Page() {
  return <SettingsPage path="security" />;
}
