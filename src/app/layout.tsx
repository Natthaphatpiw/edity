import type { Metadata, Viewport } from "next";
import "./globals.css";
import { notoSansThai } from "./fonts";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: `${BRAND.name} — ตัดต่อคลิปด้วยการพิมพ์บอก AI`,
  description:
    "เว็บตัดต่อวิดีโอสำหรับครีเอเตอร์และ KOL — ตัด แยก ใส่ข้อความ ซับ เสียงเอฟเฟกต์ เพลง และให้ AI วางแผนตัดต่อให้จากคำสั่งภาษาไทย",
};

export const viewport: Viewport = {
  themeColor: "#0b0b0c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${notoSansThai.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
