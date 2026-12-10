import type { Metadata, Viewport } from "next";
import "./globals.css";
import { itim, plexThai } from "./fonts";
import { BRAND } from "@/lib/brand";
import { SessionBridge } from "@/components/shell/SessionBridge";

export const metadata: Metadata = {
  // absolute base for og:image; set NEXT_PUBLIC_SITE_URL to the deployed origin
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${BRAND.name} · ตัดคลิปแบบที่คุณตัด จ้างครีเอเตอร์ เทมเพลตพร้อมใช้`, template: `%s · ${BRAND.short}` },
  description:
    "ส่งคลิปตัวอย่างมาให้ Edity ตัดคลิปให้แบบเดียวกัน มีเทมเพลตพร้อมใช้ สร้างเทมเพลตขายได้ และจ้างครีเอเตอร์ผ่าน Safe Pay",
  icons: { icon: "/brand/favicon.svg" },
  openGraph: { images: ["/brand/og-edity-v2.jpg"] },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${plexThai.variable} ${itim.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <SessionBridge />
      </body>
    </html>
  );
}
