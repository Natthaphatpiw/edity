import type { Metadata } from "next";
import { JobsBoard } from "@/components/market/Jobs";

export const metadata: Metadata = { title: "งานจากแบรนด์" };

export default function JobsPage() {
  return <JobsBoard />;
}
