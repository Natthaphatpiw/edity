import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginPanel } from "@/components/account/LoginPanel";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginPanel />
    </Suspense>
  );
}
