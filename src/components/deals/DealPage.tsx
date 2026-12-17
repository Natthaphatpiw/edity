"use client";

/** /deal/<token>: what a creator's own client sees. Read first, sign in only to accept. */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorCard, DealInvite } from "@/lib/api/types";
import { FEES, PLATFORMS } from "@/lib/api/types";
import { baht, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Pair } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { Dash } from "@/components/ui/Marks";
import { Page } from "@/components/ui/PageHead";
import { PlatformIcon } from "@/components/ui/Platform";
import { SaveBar } from "@/components/ui/SaveBar";
import { Face, Verified } from "@/components/market/Cover";
import { CreatorRating, topPlatform } from "@/components/market/CreatorCard";
import { LEAD, NotHere, PHONE_BAR, REST, SIDE, SPLIT, SplitSkeleton } from "@/components/market/Shape";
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
  return <SplitSkeleton title />;
}

export function DealPage() {
  const { token } = useParams<{ token: string }>();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  // asked once the session is known: the fee and the order link depend on who is looking
  const { data, error, reload } = useApi<DealData>(ready ? `/v1/market/deals/${encodeURIComponent(token)}` : null, [user?.id]);
  if (!data && error)
    return (
      <NotHere
        icon="deal"
        title="เปิดข้อเสนองานนี้ไม่ได้"
        action={
          <Button variant="line" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        }
      >
        {error} ตรวจว่าลิงก์ครบทั้งบรรทัด หรือขอลิงก์ใหม่จาก<span className="whitespace-nowrap">ครีเอเตอร์</span>
      </NotHere>
    );
  if (!data) return <DealSkeleton />;
  return <Deal d={data} token={token} signedIn={!!user} />;
}

function Deal({ d, token, signedIn }: { d: DealData; token: string; signedIn: boolean }) {
  const { deal, mine } = d;
  const c = deal.creator;
  const top = topPlatform(c);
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
  /** the one button this page is for */
  const main = (className: string, short?: boolean) =>
    signedIn ? (
      <Button size="lg" className={className} onClick={() => void accept()} disabled={busy}>
        {busy ? "กำลังเปิดงาน…" : "รับข้อเสนอนี้ ไปชำระเงิน"}
      </Button>
    ) : (
      <ButtonLink href={signInHref(`/deal/${token}`)} size="lg" className={className}>
        {short ? "เข้าสู่ระบบเพื่อรับ" : "เข้าสู่ระบบเพื่อรับข้อเสนอ"}
      </ButtonLink>
    );
  const open = deal.status !== "accepted" && deal.status !== "cancelled" && !mine;

  return (
    <Page>
      <p className="text-base text-n-700">{deal.clientName ? `ข้อเสนองานถึง ${deal.clientName}` : "ข้อเสนองาน"}</p>
      <h1 className="mt-0.5 max-w-[26ch] break-words text-3xl font-semibold md:text-4xl short:text-2xl">{deal.title}</h1>

      <div className={SPLIT}>
        <div className={LEAD}>
          <Card>
            <div className="flex items-center gap-3.5">
              <Face name={c.name} image={c.avatar} size={56} />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-lg font-semibold">
                  <Link href={`/hire/creators/${c.handle}`} target="_blank" className="-my-2.5 min-w-0 truncate py-2.5 hover:underline">
                    {c.name}
                  </Link>
                  {c.verified && <Verified />}
                </p>
                <Facts className="text-sm text-ink-2">
                  {top ? (
                    <span className="inline-flex items-center gap-1.5">
                      <PlatformIcon p={top.platform} size={14} decor /> {PLATFORMS[top.platform]} {count(top.followers)} ผู้ติดตาม
                    </span>
                  ) : null}
                  <CreatorRating c={c} />
                </Facts>
              </div>
            </div>
            {deal.note && <p className="mt-4 w-fit max-w-[62ch] whitespace-pre-line break-words rounded-2xl rounded-tl-md bg-n-100 px-4 py-3 text-base">{deal.note}</p>}

            <h2 className="mt-5 border-t border-line-2 pt-5 text-xl font-semibold">สิ่งที่คุณจะได้</h2>
            <ul className="mt-2 space-y-1.5 text-base">
              {deal.deliverables.map((x, i) => (
                <li key={i} className="flex gap-2.5">
                  <Dash /> <span className="min-w-0 break-words">{x}</span>
                </li>
              ))}
              {deal.editableHandoff && (
                <li className="flex gap-2.5">
                  <Dash /> ไฟล์โปรเจกต์ที่เปิดแก้ข้อความหรือราคาเองได้ใน Edity
                </li>
              )}
            </ul>
          </Card>
        </div>

        <aside className={SIDE}>
          <Card tone="sky" aria-labelledby="price-h" className="lg:sticky lg:top-28 low:static">
            <h2 id="price-h" className="sr-only">
              ราคา
            </h2>
            <p className="text-sm font-medium text-n-700">รวมที่ต้องชำระ</p>
            <p className="tnum text-3xl font-semibold">{baht(d.total)}</p>
            <dl className="mt-2 divide-y divide-line">
              <Pair name="ราคางาน">{baht(deal.price)}</Pair>
              {deal.editableHandoff && <Pair name="ไฟล์โปรเจกต์">{baht(FEES.editableHandoffThb)}</Pair>}
              <Pair name="ค่าบริการ">{d.buyerFee > 0 ? baht(d.buyerFee) : "ไม่มี"}</Pair>
            </dl>
            <div className="mt-4">
              {open ? (
                <>
                  {main("w-full max-lg:hidden short:!inline-flex")}
                  <Problem className="lg:mt-3">{err}</Problem>
                  <p className="text-sm text-n-700 lg:mt-3 short:mt-3">
                    {signedIn ? "ยังไม่ตัดเงินตอนนี้ หน้าถัดไปมีข้อตกลงให้อ่านอีกครั้งก่อนชำระ" : "ใช้บัญชี Google หรืออีเมลได้ เข้าแล้วจะกลับมาที่หน้านี้"} ลิงก์ใช้ได้ถึง {thDate(deal.expiresAt)}
                  </p>
                </>
              ) : (
                <Closed deal={deal} token={token} signedIn={signedIn} />
              )}
            </div>
            <p className="mt-4 flex items-start gap-2.5 border-t border-line pt-4 text-sm text-n-700">
              <Duo name="shield" size={20} />
              ชำระเงิน ดูร่าง ขอแก้ และคุยกับครีเอเตอร์ในหน้าเดียวหลังกดรับ
            </p>
          </Card>
        </aside>

        <div className={REST}>
          <Card>
            <CardHead title="ข้อตกลง" />
            <dl className="mt-1 divide-y divide-line-2 text-base">
              <Term k="ส่งร่างแรก">
                ภายใน {deal.days} วัน {deal.sendsProduct ? "นับจากวันที่ครีเอเตอร์ได้รับสินค้าจากคุณ" : "นับจากวันที่ชำระเงิน"}
              </Term>
              <Term k="ขอแก้">{deal.revisions > 0 ? `ได้ ${deal.revisions} ครั้ง` : "ไม่รวมรอบแก้"}</Term>
              <Term k="ยิงแอด">{adRights(deal.sparkAdsDays)}</Term>
              <Term k="การจ่ายเงิน">เงินพักไว้ที่ Edity ครีเอเตอร์ได้รับเมื่องานเสร็จ ถ้าคุณไม่ตอบภายใน {FEES.autoApproveHours} ชั่วโมงหลังส่งงาน ถือว่าอนุมัติ</Term>
              {deal.termsText && <Term k="เพิ่มเติม">{deal.termsText}</Term>}
            </dl>
          </Card>
        </div>
      </div>

      {open && (
        <SaveBar className={PHONE_BAR}>
          <span className="tnum min-w-0 text-lg leading-tight font-semibold">{baht(d.total)}</span>
          {main("ml-auto !h-12 shrink-0 !px-5 !text-base", true)}
        </SaveBar>
      )}
    </Page>
  );
}

function Term({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 py-3 last:pb-0 @lg:grid-cols-[120px_minmax(0,1fr)]">
      <dt className="text-ink-2">{k}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words">{children}</dd>
    </div>
  );
}

/** why there is nothing to accept here, and where to go instead */
function Closed({ deal, token, signedIn }: { deal: DealData["deal"]; token: string; signedIn: boolean }) {
  if (deal.status === "accepted")
    return deal.orderId ? (
      <ButtonLink href={`/orders/${deal.orderId}`} size="lg" className="w-full">
        เปิดงานนี้
      </ButtonLink>
    ) : (
      <>
        <p className="text-base">ข้อเสนอนี้มีคนกดรับแล้ว{!signedIn && " ถ้าเป็นคุณ เข้าสู่ระบบด้วยบัญชีเดิมเพื่อเปิดงาน"}</p>
        {!signedIn && (
          <ButtonLink href={signInHref(`/deal/${token}`)} variant="line" className="mt-3 w-full">
            เข้าสู่ระบบ
          </ButtonLink>
        )}
      </>
    );
  if (deal.status === "cancelled") return <p className="text-base">ลิงก์นี้ปิดไปแล้ว ขอลิงก์ใหม่จาก {deal.creator.name} ได้</p>;
  return (
    <>
      <p className="text-base">นี่คือหน้าที่ลูกค้าจะเห็น ส่งลิงก์นี้ให้เขากดรับ</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={dealUrl(token)} label="คัดลอกลิงก์" variant="ink" />
        <ButtonLink href="/hub/deals" variant="line" size="sm">
          กลับไปหน้างาน
        </ButtonLink>
      </div>
    </>
  );
}
