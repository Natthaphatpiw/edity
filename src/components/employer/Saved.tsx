"use client";

/** /employer/saved: creators the employer starred, newest first. */
import { useApi } from "@/lib/api/hooks";
import type { CreatorCard } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { CreatorRows } from "@/components/market/CreatorCard";
import { RowsSkeleton } from "@/components/market/ServiceCard";

export function EmployerSaved() {
  const { data, error, reload } = useApi<{ items: CreatorCard[]; total: number }>("/v1/employer/saved");
  const n = data?.items.length ?? 0;

  return (
    <Page>
      <PageHead
        title="ครีเอเตอร์ที่เก็บไว้"
        sub={
          n > 0 ? (
            <>
              เก็บไว้ <span className="tnum">{n}</span> คน กดดาวอีกครั้งเพื่อเอาออก ผู้ติดตามและยอดดูเป็นตัวเลขที่ครีเอเตอร์กรอกเอง
            </>
          ) : (
            "คนที่คุณกดดาวไว้จะมาอยู่ที่นี่ ให้กลับมาเทียบกันก่อนตัดสินใจจ้าง"
          )
        }
        action={
          n > 0 ? (
            <ButtonLink href="/employer/find" variant="line">
              หาครีเอเตอร์เพิ่ม
            </ButtonLink>
          ) : undefined
        }
      />
      <div className="mt-5 md:mt-6">
        {error && !data ? (
          <Empty
            icon="star"
            title="โหลดรายชื่อที่เก็บไว้ไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !data ? (
          <RowsSkeleton rows={3} />
        ) : n === 0 ? (
          <Empty icon="star" title="ยังไม่ได้เก็บครีเอเตอร์คนไหน" action={<ButtonLink href="/employer/find">ไปหาครีเอเตอร์</ButtonLink>}>
            กดรูปดาวท้ายแถวของครีเอเตอร์ หรือปุ่มเก็บไว้ก่อนในผลที่ AI หาให้
          </Empty>
        ) : (
          <CreatorRows items={data.items.map((c) => ({ ...c, saved: true }))} />
        )}
      </div>
    </Page>
  );
}
