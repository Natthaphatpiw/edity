import type { Metadata } from "next";
import { EmployerProfileForm } from "@/components/employer/Profile";

export const metadata: Metadata = { title: "ข้อมูลนายจ้าง" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  return <EmployerProfileForm />;
}
