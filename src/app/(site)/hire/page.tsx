import type { Metadata } from "next";
import { HireBrowse } from "@/components/market/HireBrowse";

export const metadata: Metadata = { title: "จ้างครีเอเตอร์" };

export default function HirePage() {
  return <HireBrowse />;
}
