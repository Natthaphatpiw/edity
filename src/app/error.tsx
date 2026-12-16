"use client";

import { useEffect } from "react";
import { Lost } from "@/components/shell/Lost";
import { Logo } from "@/components/ui/Logo";
import { SkyTop } from "@/components/ui/SkyTop";
import { Button, ButtonLink } from "@/components/ui/Button";

/** anything a page did not expect: say the work is safe, let the person try again */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : "";
  return (
    <main className="relative isolate min-h-dvh">
      <SkyTop />
      <div className="wrap pt-6">
        <Logo />
      </div>
      <Lost
        title="หน้านี้เปิดไม่สำเร็จ"
        actions={
          <>
            <Button onClick={() => retry()}>ลองอีกครั้ง</Button>
            <ButtonLink href="/" variant="line">
              กลับหน้าแรก
            </ButtonLink>
          </>
        }
      >
        งานที่บันทึกไว้แล้วยังอยู่ครบ ถ้าลองอีกครั้งแล้วยังไม่ได้ รอสักครู่แล้วเปิดใหม่
        {digest && <span className="mt-2 block text-sm">รหัสข้อผิดพลาด {digest}</span>}
      </Lost>
    </main>
  );
}
