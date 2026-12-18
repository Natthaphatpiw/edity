"use client";

/** One campaign: what to do next on top, every creator in one table, then the brief beside the job post. */
import Link from "next/link";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { api } from "@/lib/api/client";
import { CAMPAIGN_GOALS, type CampaignMember } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { hasBrief, readBrief } from "@/lib/market/brief";
import { baht, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { Empty } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import type { EmployerPlanState } from "../plan-state";
import { InvitePicker } from "./InvitePicker";
import { HireDialog, RemoveDialog, TrackingDialog } from "./MemberDialogs";
import { RIGHTS_LABEL, type CampaignDetail } from "./model";
import { Tracker, type MemberAction } from "./Tracker";

type Open = { kind: MemberAction; m: CampaignMember } | { kind: "invite" | "finish" } | null;

export function CampaignView({ detail, plan, reload, onEdit, notice = null }: { detail: CampaignDetail; plan: EmployerPlanState; reload: () => void; onEdit: () => void; /** what the last edit did */ notice?: string | null }) {
  const { campaign: c, members, pack } = detail;
  const openCheckout = useCheckout((s) => s.openCheckout);
  const accepting = !!c.jobOpen;
  const [open, setOpen] = useState<Open>(null);
  const [done, setDone] = useState<string | null>(notice);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = members.filter((m) => m.status === "applied").length;
  const unpaid = members.filter((m) => m.order?.status === "awaiting_payment" && !m.order.stuck && !m.creator?.demo).length;
  const toCheck = members.filter((m) => m.order?.status === "draft_submitted" || m.order?.status === "posted").length;
  const hired = members.filter((m) => m.order).length;
  const ended = c.status === "completed";

  const finish = (text: string) => {
    setOpen(null);
    setDone(text);
    reload();
  };
  const patch = async (body: object, text: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await api(`/v1/employer/campaigns/${c.id}`, { method: "PATCH", body });
      finish(text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const payAll = () =>
    openCheckout({
      kind: "campaign",
      itemId: c.id,
      heading: `ชำระค่าจ้าง ${unpaid} คน`,
      sub: `แคมเปญ ${c.title} เงินพักไว้กับ Edity จนกว่าแต่ละงานจะจบ`,
      onSuccess: () => finish("รับชำระแล้ว ครีเอเตอร์เริ่มงานได้เลย"),
    });

  return (
    <Page>
      <Link href="/employer/campaigns" className="-ml-1 -mt-2 mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-n-700 hover:text-ink">
        <ChevronLeft size={18} aria-hidden /> แคมเปญทั้งหมด
      </Link>
      <PageHead
        title={c.title}
        sub={
          <Facts as="span" className="tnum">
            {CAMPAIGN_GOALS[c.goal]}
            {c.budgetPerCreator > 0 ? `${baht(c.budgetPerCreator)} ต่อคน` : "แลกสินค้า"}
            {`จ้างแล้ว ${hired} จาก ${pack ? pack.clipsTotal : c.creatorsWanted} คน`}
            {pack && `ใช้แพ็กไป ${pack.clipsUsed} จาก ${pack.clipsTotal} คลิป`}
          </Facts>
        }
        action={
          ended ? undefined : (
            <>
              <Button variant="line" onClick={onEdit}>
                แก้แคมเปญ
              </Button>
              {!c.jobRemoved && (
                <Button variant={unpaid || !members.length ? "line" : "ink"} onClick={() => setOpen({ kind: "invite" })}>
                  ชวนครีเอเตอร์
                </Button>
              )}
            </>
          )
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 [&:not(:empty)]:mt-4" aria-live="polite">
        {done && <p className="rounded-2xl bg-good-tint px-4 py-3 font-medium">{done}</p>}
        {error && <Problem>{error}</Problem>}
        {c.jobRemoved && <p className="rounded-2xl bg-bad-tint px-4 py-3 text-bad">ทีม Edity นำประกาศรับสมัครของแคมเปญนี้ออกแล้ว จึงชวนหรือจ้างคนเพิ่มไม่ได้ งานที่จ่ายเงินแล้วทำต่อได้ตามเดิม</p>}
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:mt-6 md:gap-5">
        {unpaid > 0 && (
          <Card as="div" tone="sky" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-xl font-semibold">
                จ้างแล้ว <span className="tnum">{unpaid}</span> คน ยังไม่ได้ชำระ
              </p>
              <p className="mt-0.5 text-n-700">งานเริ่มหลังเงินเข้า Safe Pay{unpaid > 1 && " จ่ายรวมครั้งเดียวหรือแยกทีละคนก็ได้"}</p>
            </div>
            <Button onClick={payAll} className="max-sm:w-full">
              {unpaid > 1 ? `ชำระทั้ง ${unpaid} คน` : "ชำระเงิน"}
            </Button>
          </Card>
        )}

        {members.length === 0 ? (
          <section aria-label="ครีเอเตอร์ในแคมเปญ">
            <Empty
              icon="users"
              title={ended ? "แคมเปญนี้จบแล้วโดยไม่ได้จ้างใคร" : "ยังไม่มีครีเอเตอร์ในแคมเปญ"}
              action={
                ended || c.jobRemoved ? undefined : (
                  <>
                    <Button onClick={() => setOpen({ kind: "invite" })}>ชวนครีเอเตอร์</Button>
                    <ButtonLink href="/employer/find" variant="line">
                      ให้ AI ช่วยหา
                    </ButtonLink>
                  </>
                )
              }
            >
              {ended || c.jobRemoved ? undefined : accepting ? "ประกาศเปิดรับอยู่ คนที่สนใจจะขึ้นที่นี่เอง หรือจะชวนคนที่ชอบก่อนก็ได้" : "ชวนคนที่ชอบได้ทีละหลายคน หรือเปิดรับสมัครบนบอร์ดงาน"}
            </Empty>
          </section>
        ) : (
          <Card aria-labelledby="crew-h" className="!pb-2">
            <CardHead
              id="crew-h"
              title={
                <>
                  ครีเอเตอร์ในแคมเปญ <span className="tnum font-normal text-ink-2">{members.length}</span>
                </>
              }
              sub={
                !ended && ((ready > 0 && !c.jobRemoved) || toCheck > 0) ? (
                  <>
                    {ready > 0 && !c.jobRemoved && (
                      <>
                        <b className="tnum font-semibold text-ink">{ready}</b> คนพร้อมรับงาน กดจ้างคนที่ใช่ได้เลย{" "}
                      </>
                    )}
                    {toCheck > 0 && (
                      <>
                        <b className="tnum font-semibold text-ink">{toCheck}</b> งานรอคุณตรวจ
                      </>
                    )}
                  </>
                ) : undefined
              }
            />
            <Tracker campaign={c} members={members} onAction={(kind, m) => setOpen({ kind, m })} />
          </Card>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]">
          <BriefSummary detail={detail} />
          <Card aria-labelledby="post-h" className="@max-4xl:order-first">
            <CardHead id="post-h" title="รับสมัครบนบอร์ดงาน" />
            <p className="mt-0.5 text-sm text-ink-2">
              {c.jobRemoved ? "ทีม Edity นำประกาศออกแล้ว เปิดรับสมัครไม่ได้" : accepting ? "เปิดรับอยู่ ครีเอเตอร์ที่ยื่นเข้ามาจะขึ้นในตารางนี้เอง" : ended ? "ปิดรับแล้ว" : "ปิดอยู่ มีเฉพาะคนที่คุณชวน"}
            </p>
            {(c.jobId || !ended) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {!ended && !c.jobRemoved && (
                  <Button variant="line" disabled={busy} onClick={() => void patch({ publish: !accepting }, accepting ? "ปิดรับสมัครแล้ว" : "เปิดรับสมัครบนบอร์ดงานแล้ว")}>
                    {accepting ? "ปิดรับสมัคร" : "เปิดรับสมัคร"}
                  </Button>
                )}
                {c.jobId && (
                  <ButtonLink href={`/jobs/${c.jobId}`} variant="quiet" className={ended || c.jobRemoved ? "-ml-5.5" : undefined}>
                    ดูประกาศ
                  </ButtonLink>
                )}
              </div>
            )}
            <div className="-mb-2 mt-5 border-t border-line-2 pt-2">
              {ended ? (
                <Button variant="line" disabled={busy} onClick={() => void patch({ status: "active" }, "เปิดแคมเปญอีกครั้งแล้ว")}>
                  เปิดแคมเปญอีกครั้ง
                </Button>
              ) : (
                <Button variant="quiet" className="-ml-5.5" onClick={() => setOpen({ kind: "finish" })}>
                  จบแคมเปญ
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>

      {open?.kind === "invite" && <InvitePicker campaign={c} members={members} onInvited={finish} onClose={() => setOpen(null)} />}
      {open?.kind === "hire" && <HireDialog campaign={c} m={open.m} pack={pack} feePct={plan.plans[plan.plan].buyerFeePct} onDone={finish} onClose={() => setOpen(null)} />}
      {open?.kind === "remove" && <RemoveDialog campaign={c} m={open.m} onDone={finish} onClose={() => setOpen(null)} />}
      {open?.kind === "tracking" && <TrackingDialog m={open.m} onDone={finish} onClose={() => setOpen(null)} />}
      {open?.kind === "finish" && (
        <Modal
          title="จบแคมเปญนี้"
          sub="ประกาศจะปิดรับสมัคร และชวนหรือจ้างเพิ่มไม่ได้ งานที่จ้างไปแล้วเดินต่อจนเสร็จตามปกติ เปิดแคมเปญอีกครั้งได้ทุกเมื่อ"
          onClose={() => setOpen(null)}
          busy={busy}
          footer={
            <>
              <Button variant="quiet" onClick={() => setOpen(null)} disabled={busy}>
                ยังไม่จบ
              </Button>
              <Button disabled={busy} onClick={() => void patch({ status: "completed" }, "จบแคมเปญแล้ว")}>
                {busy ? "กำลังบันทึก" : "จบแคมเปญ"}
              </Button>
            </>
          }
        >
          {error && <Problem>{error}</Problem>}
        </Modal>
      )}
    </Page>
  );
}

function BriefSummary({ detail: { campaign: c } }: { detail: CampaignDetail }) {
  const b = readBrief(c.brief);
  const rows = (
    [
      ["สินค้า", b.product || c.productName],
      ["จุดขายที่ต้องพูด", b.sellingPoints.join("\n")],
      ["ห้ามใช้คำเหล่านี้", b.bannedClaims.join("\n")],
      ["ต้องเห็นในคลิป", b.mustShow],
      ["ความยาว", b.lengthSec ? `ประมาณ ${b.lengthSec} วินาที` : ""],
      ["สิทธิ์ยิงแอด", RIGHTS_LABEL[c.sparkAdsDays] ?? `${c.sparkAdsDays} วัน`],
      ["ขอเพิ่ม", [c.threeHooks && "เปิดคลิป 3 แบบ", c.evergreen && "พูดแบบใช้ได้นาน", c.editableHandoff && "ไฟล์โปรเจกต์ไปแก้ต่อ"].filter(Boolean).join(", ")],
      ["ร่างแรก", `ภายใน ${c.days} วัน`],
      ["ข้อตกลงเพิ่มเติม", c.agreementText],
      ["รายละเอียดอื่น", b.extra],
    ] as [string, string][]
  ).filter(([, v]) => v);
  return (
    <Card aria-labelledby="terms-h">
      <CardHead id="terms-h" title="บรีฟและเงื่อนไข" sub={hasBrief(b) ? undefined : "ยังไม่ได้เขียนบรีฟ กดแก้แคมเปญเพื่อเติม ครีเอเตอร์จะได้รู้ว่าต้องทำอะไร"} />
      <dl className="mt-2 divide-y divide-line-2">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-0.5 py-3 @2xl:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{k}</dt>
            <dd className="max-w-[68ch] whitespace-pre-line">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-line-2 pt-3 text-sm text-ink-2">สร้างเมื่อ {thDate(c.createdAt)}</p>
    </Card>
  );
}
