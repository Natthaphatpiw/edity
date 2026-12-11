import type { Metadata } from "next";
import { EmployerFind } from "@/components/employer/Find";

export const metadata: Metadata = { title: "หาครีเอเตอร์" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  return <EmployerFind />;
}
