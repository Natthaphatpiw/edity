import type { Metadata } from "next";
import { EditorApp } from "@/components/editor/EditorApp";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Editor · ${BRAND.name}`,
};

export default function EditorPage() {
  return <EditorApp />;
}
