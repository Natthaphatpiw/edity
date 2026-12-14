"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Settings } from "@/components/auth/settings/settings";
import { AuthUi } from "./AuthUi";

/** /account/settings/account and /account/settings/security: name, picture, email, password, devices */
export function SettingsScreen({ path, google }: { path: string; google: boolean }) {
  return (
    <AuthUi google={google} redirectTo={`/account/settings/${path}`}>
      <div className="mx-auto max-w-[720px] px-4 pb-16 pt-8 sm:px-6">
        <Link href="/account" className="inline-flex min-h-8 items-center gap-1 text-sm font-medium pointer-coarse:min-h-11 text-ink-2 hover:text-ink">
          <ChevronLeft size={16} aria-hidden />
          บัญชีของฉัน
        </Link>
        <h1 className="mt-3 text-2xl font-bold">ตั้งค่าบัญชี</h1>
        <p className="mt-1 max-w-[56ch] text-ink-2">ชื่อ รูป อีเมล รหัสผ่าน และอุปกรณ์ที่เข้าสู่ระบบอยู่</p>
        <Settings path={path} className="mt-7" />
      </div>
    </AuthUi>
  );
}
