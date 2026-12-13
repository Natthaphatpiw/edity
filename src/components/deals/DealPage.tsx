"use client";

/** /deal/<token>: what a creator's own client sees. Read first, sign in only to accept. */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorCard, DealInvite } from "@/lib/api/types";
import { FEES, PLATFORMS } from "@/lib/api/types";
import { baht, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { CreatorRating, topPlatform } from "@/components/market/CreatorCard";
import { Problem } from "@/components/workspace/Modal";
import { dealUrl } from "./DealForm";
import { adRights, CopyButton, type RoomData } from "./shared";

interface DealData {
  /** `orderId` is only there for the two people the order belongs to */
  deal: DealInvite & { creator: CreatorCard };
  mine: boolean;
  buyerFee: number;
  total: number;
}

export function DealSkeleton() {
  return (
    <div className="mx-auto max-w-[920px] px-4 py-10 sm:px-6" aria-busy="true" aria-label="กำลังเปิดข้อเสนองาน">
      <div className="h-8 w-2/3 animate-pulse rounded-[12px] bg-n-100" />
      <div className="mt-6 h-64 animate-pulse rounded-[18px] bg-n-100" />
    </div>
  );
}

export function DealPage() {
  const { token } = useParams<{ token: string }>();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  // asked once the session is known: the fee and the order link depend on who is looking
  const { data, error, reload } = useApi<DealData>(ready ? `/v1/market/deals/${encodeURIComponent(token)}` : null, [user?.id]);
  if (!data && error)
    return (
      <div className="mx-auto max-w-[640px] px-4 py-16 sm:px-6">
        <h1 className="text-[1.6rem] font-bold">เปิดข้อเสนองานนี้ไม่ได้</h1>
        <p className="mt-2 text-ink-2">{error} ตรวจว่าลิงก์ครบทั้งบรรทัด หรือขอลิงก์ใหม่จากครีเอเตอร์</p>
        <Button variant="line" className="mt-5" onClick={reload}>
          ลองอีกครั้ง
        </Button>
      </div>
    );
  if (!data) return <DealSkeleton />;
  return <Deal d={data} token={token} signedIn={!!user} />;
}

function Deal({ d, token, signedIn }: { d: DealData; token: string; signedIn: boolean }) {
  const { deal, mine } = d;
  const c = deal.creator;
  const top = topPlatform(c);
  return (
    <div className="mx-auto max-w-[960px] px-4 pb-16 pt-8 sm:px-6 md:pt-12">
      <p className="text-[15px] text-ink-2">{deal.clientName ? `ข้อเสนองานถึง ${deal.clientName}` : "ข้อเสนองาน"}</p>
      <h1 className="mt-1 max-w-[26ch] break-words text-[1.8rem] font-bold leading-snug md:text-[2.2rem]">{deal.title}</h1>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div className="flex items-start gap-3.5">
            <Initial name={c.name} image={c.avatar} size={52} />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[16px] font-semibold leading-snug">
                <Link href={`/hire/creators/${c.handle}`} target="_blank" className="min-w-0 truncate hover:underline">
                  {c.name}
                </Link>
                {c.verified && <BadgeCheck size={16} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 text-[14px] text-ink-2">
                {top && (
                  <span className="inline-flex items-center gap-1.5">
                    <PlatformIcon p={top.platform} size={14} /> {PLATFORMS[top.platform]} {count(top.followers)} ผู้ติดตาม
                  </span>
                )}
                <CreatorRating c={c} />
              </p>
            </div>
          </div>

          {deal.note && <p className="mt-6 max-w-[62ch] whitespace-pre-line break-words text-[16px] leading-relaxed">{deal.note}</p>}

          <h2 className="mt-8 text-[1.15rem] font-bold">สิ่งที่คุณจะได้</h2>
          <ul className="mt-3 space-y-2 text-[16px]">
            {deal.deliverables.map((x, i) => (
              <li key={i} className="flex gap-2">
                <Dash /> <span className="min-w-0 break-words">{x}</span>
              </li>
            ))}
            {deal.editableHandoff && (
              <li className="flex gap-2">
                <Dash /> ไฟล์โปรเจกต์ที่เปิดแก้ข้อความหรือราคาเองได้ใน Edity
              </li>
            )}
          </ul>

          <h2 className="mt-8 text-[1.15rem] font-bold">ข้อตกลง</h2>
          <dl className="mt-3 divide-y divide-line-2 border-y border-line-2 text-[15px]">
            <Term k="ส่งร่างแรก">
              ภายใน {deal.days} วัน {deal.sendsProduct ? "นับจากวันที่ครีเอเตอร์ได้รับสินค้าจากคุณ" : "นับจากวันที่ชำระเงิน"}
            </Term>
            <Term k="ขอแก้">{deal.revisions > 0 ? `ได้ ${deal.revisions} ครั้ง` : "ไม่รวมรอบแก้"}</Term>
            <Term k="ยิงแอด">{adRights(deal.sparkAdsDays)}</Term>
            <Term k="การจ่ายเงิน">เงินพักไว้ที่ Edity ครีเอเตอร์ได้รับเมื่องานเสร็จ ถ้าคุณไม่ตอบภายใน {FEES.autoApproveHours} ชั่วโมงหลังส่งงาน ถือว่าอนุมัติ</Term>
            {deal.termsText && <Term k="เพิ่มเติม">{deal.termsText}</Term>}
          </dl>
        </div>

        <aside className="md:sticky md:top-24 md:self-start">
          <div className="rounded-[18px] border border-line bg-white p-5 sm:p-6">
            <h2 className="sr-only">ราคา</h2>
            <dl className="space-y-1.5 text-[15px]">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-2">ราคางาน</dt>
                <dd className="tnum">{baht(deal.price)}</dd>
              </div>
              {deal.editableHandoff && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-2">ไฟล์โปรเจกต์</dt>
                  <dd className="tnum">{baht(FEES.editableHandoffThb)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-2">ค่าบริการ</dt>
                <dd className="tnum">{d.buyerFee > 0 ? baht(d.buyerFee) : "ไม่มี"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-line-2 pt-3 font-semibold">
                <dt>รวมที่ต้องชำระ</dt>
                <dd className="tnum text-[1.5rem] font-bold leading-tight">{baht(d.total)}</dd>
              </div>
            </dl>
            <div className="mt-5">
              <Answer d={d} token={token} signedIn={signedIn} mine={mine} />
            </div>
          </div>
          <p className="mt-4 flex items-start gap-2 px-1 text-[14px] leading-relaxed text-ink-2">
            <ShieldCheck size={17} className="mt-0.5 shrink-0 text-good" aria-hidden />
            ชำระเงิน ดูร่าง ขอแก้ และคุยกับครีเอเตอร์ในหน้าเดียวหลังกดรับ
          </p>
        </aside>
      </div>
    </div>
  );
}

function Term({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[120px_minmax(0,1fr)]">
      <dt className="text-ink-2">{k}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words">{children}</dd>
    </div>
  );
}

/** the one button this page is for, or why there is none */
function Answer({ d, token, signedIn, mine }: { d: DealData; token: string; signedIn: boolean; mine: boolean }) {
  const { deal } = d;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const accept = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<RoomData>(`/v1/market/deals/${encodeURIComponent(token)}/accept`, { method: "POST" });
      router.push(`/orders/${r.order.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  if (deal.status === "accepted")
    return deal.orderId ? (
      <ButtonLink href={`/orders/${deal.orderId}`} className="w-full">
        เปิดงานนี้
      </ButtonLink>
    ) : (
      <>
        <p className="text-[15px] leading-relaxed">ข้อเสนอนี้มีคนกดรับแล้ว{!signedIn && " ถ้าเป็นคุณ เข้าสู่ระบบด้วยบัญชีเดิมเพื่อเปิดงาน"}</p>
        {!signedIn && (
          <ButtonLink href={signInHref(`/deal/${token}`)} variant="line" className="mt-3 w-full">
            เข้าสู่ระบบ
          </ButtonLink>
        )}
      </>
    );
  if (deal.status === "cancelled") return <p className="text-[15px] leading-relaxed">ลิงก์นี้ปิดไปแล้ว ขอลิงก์ใหม่จาก {deal.creator.name} ได้</p>;
  if (mine)
    return (
      <>
        <p className="text-[15px] leading-relaxed">นี่คือหน้าที่ลูกค้าจะเห็น ส่งลิงก์นี้ให้เขากดรับ</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={dealUrl(token)} label="คัดลอกลิงก์" variant="ink" />
          <ButtonLink href="/hub/deals" variant="line" size="sm">
            กลับไปหน้างาน
          </ButtonLink>
        </div>
      </>
    );
  return (
    <>
      {signedIn ? (
        <Button size="lg" className="w-full" onClick={() => void accept()} disabled={busy}>
          {busy ? "กำลังเปิดงาน…" : "รับข้อเสนอนี้ ไปชำระเงิน"}
        </Button>
      ) : (
        <ButtonLink href={signInHref(`/deal/${token}`)} size="lg" className="w-full">
          เข้าสู่ระบบเพื่อรับข้อเสนอ
        </ButtonLink>
      )}
      <Problem className="mt-3">{err}</Problem>
      <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">{signedIn ? "ยังไม่ตัดเงินตอนนี้ หน้าถัดไปมีข้อตกลงให้อ่านอีกครั้งก่อนชำระ" : "ใช้บัญชี Google หรืออีเมลได้ เข้าแล้วจะกลับมาที่หน้านี้"} ลิงก์ใช้ได้ถึง {thDate(deal.expiresAt)}</p>
    </>
  );
}
