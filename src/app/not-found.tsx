import type { Metadata } from "next";
import { Lost } from "@/components/shell/Lost";
import { SiteFrame } from "@/components/shell/SiteFrame";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "ไม่พบหน้านี้" };

export default function NotFound() {
  return (
    <SiteFrame>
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
    </SiteFrame>
  );
}
