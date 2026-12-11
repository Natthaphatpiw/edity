import type { Metadata } from "next";
import { EmployerHome } from "@/components/employer/Home";

// the layout's title template only reaches pages below this one, so the home page names the area itself
export const metadata: Metadata = { title: "สำหรับนายจ้าง" };

// the workspace shell shows these pages only once the signed-in session is known, so a
// navigation here waits for it by design
export const instant = false;

export default function Page() {
  return <EmployerHome />;
}
