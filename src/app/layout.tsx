import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { notoSansThai } from "./fonts";
import { BRAND } from "@/lib/brand";
import { SessionBridge } from "@/components/shell/SessionBridge";
import { PageViews } from "@/components/shell/PageViews";
import { BrokenPictures } from "@/components/shell/BrokenPictures";
import { CheckoutModal } from "@/components/billing/CheckoutModal";
import { ToastHost } from "@/components/ui/Toast";

export const metadata: Metadata = {
  // absolute base for og:image; set NEXT_PUBLIC_SITE_URL to the deployed origin
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${BRAND.name} ตัดคลิปแบบที่คุณตัด จ้างครีเอเตอร์ เทมเพลตพร้อมใช้`, template: `%s | ${BRAND.short}` },
  description:
    "ส่งคลิปตัวอย่างมาให้ Edity ตัดคลิปให้แบบเดียวกัน มีเทมเพลตพร้อมใช้ สร้างเทมเพลตขายได้ และจ้างครีเอเตอร์ผ่าน Safe Pay",
  icons: { icon: "/brand/favicon.svg" },
  openGraph: { images: ["/brand/og-edity-v2.jpg"] },
};

export const viewport: Viewport = {
  themeColor: "#b9d7f9",
  // draw to the edges; globals.css and the fixed bars keep clear of the safe areas
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${notoSansThai.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <BrokenPictures />
        <SessionBridge />
        <CheckoutModal />
        <ToastHost />
        {/* reads the path, which on a dynamic route is known only at request time */}
        <Suspense fallback={null}>
          <PageViews />
        </Suspense>
      </body>
    </html>
  );
}
