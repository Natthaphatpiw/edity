import type { Metadata } from "next";
import { EmployerSaved } from "@/components/employer/Saved";

export const metadata: Metadata = { title: "ครีเอเตอร์ที่เก็บไว้" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  return <EmployerSaved />;
}
