"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Settings } from "@/components/auth/settings/settings";
import { Page, PageHead } from "@/components/ui/PageHead";
import { AuthUi } from "./AuthUi";
import { DeleteAccount } from "./DeleteAccount";

/** /account/settings/account, /security and /blocked: name, picture, email, password, devices, deleting the account, who I blocked */
export function SettingsScreen({ path, google }: { path: string; google: boolean }) {
  return (
    <AuthUi google={google} redirectTo={`/account/settings/${path}`}>
      <Page narrow>
        <Link href="/account" className="-mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-n-700 hover:text-ink hover:underline">
          <ChevronLeft size={16} aria-hidden />
          บัญชีของฉัน
        </Link>
        <PageHead title="ตั้งค่าบัญชี" sub="ชื่อ รูป อีเมล รหัสผ่าน อุปกรณ์ที่เข้าสู่ระบบอยู่ และคนที่บล็อกไว้" />
        <Settings path={path} className="mt-5" />
        {path === "security" && <DeleteAccount />}
      </Page>
    </AuthUi>
  );
}
