import type { Metadata } from "next";
import { AIImageStudio } from "@/components/studio/AIImageStudio";

export const metadata: Metadata = { title: "สร้างภาพด้วย AI" };

export default function ImagesPage() {
  return <AIImageStudio mode="page" />;
}
