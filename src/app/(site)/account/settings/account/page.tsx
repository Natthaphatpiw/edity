import type { Metadata } from "next";
import { SettingsPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "ตั้งค่าบัญชี", robots: { index: false } };

export default function Page() {
  return <SettingsPage path="account" />;
}
