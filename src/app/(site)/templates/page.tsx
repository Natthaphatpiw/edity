import type { Metadata } from "next";
import { TemplatesFeed } from "@/components/templates/TemplatesFeed";

export const metadata: Metadata = { title: "เทมเพลต" };

export default function TemplatesPage() {
  return <TemplatesFeed />;
}
