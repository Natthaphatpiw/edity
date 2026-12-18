import type { Metadata } from "next";
import { SettingsPage } from "@/components/account/AuthPage";

export const metadata: Metadata = { title: "คนที่บล็อก", robots: { index: false } };

export default function Page() {
  return <SettingsPage path="blocked" />;
}
