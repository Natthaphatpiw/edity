import type { Metadata } from "next";
import { Lost } from "@/components/shell/Lost";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { MAIN_TARGET } from "@/components/shell/SkipLink";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "ไม่พบหน้านี้" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main {...MAIN_TARGET} className="min-h-[60vh]">
        <Lost
          title="ไม่พบหน้านี้"
          actions={
            <>
              <ButtonLink href="/">กลับหน้าแรก</ButtonLink>
              <ButtonLink href="/templates" variant="line">
                ดูเทมเพลต
              </ButtonLink>
            </>
          }
        >
          ลิงก์อาจพิมพ์ผิด หรือหน้าถูกลบไปแล้ว ถ้าเป็นลิงก์ตรวจงานหรือลิงก์ดีล ลองขอลิงก์ใหม่จากคนที่ส่งมา
        </Lost>
      </main>
      <SiteFooter />
    </>
  );
}
