import type { Metadata } from "next";
import { Studio } from "@/components/studio/Studio";

export const metadata: Metadata = { title: "ตัดคลิปด้วย AI" };

export default function StudioPage() {
  return <Studio />;
}
