"use client";

/** One campaign: what to do next on top, every creator in one table, the brief folded below. */
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { CAMPAIGN_GOALS, type CampaignMember } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { hasBrief, readBrief } from "@/lib/market/brief";
import { baht, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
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
  const unpaid = members.filter((m) => m.order?.status === "awaiting_payment" && !m.creator?.demo).length;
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
      <Link href="/employer/campaigns" className="inline-flex min-h-10 items-center text-[14px] text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink">
        แคมเปญทั้งหมด
      </Link>
      <PageHead
        title={c.title}
        sub={
          <>
            {CAMPAIGN_GOALS[c.goal]} · <span className="tnum">{c.budgetPerCreator > 0 ? `${baht(c.budgetPerCreator)} ต่อคน` : "แลกสินค้า"}</span> · จ้างแล้ว{" "}
            <span className="tnum">
              {hired} จาก {pack ? pack.clipsTotal : c.creatorsWanted}
            </span>{" "}
            คน{pack && ` · ใช้แพ็กไป ${pack.clipsUsed} จาก ${pack.clipsTotal} คลิป`}
          </>
        }
        action={
          ended ? undefined : (
            <>
              <Button variant="quiet" onClick={onEdit}>
                แก้แคมเปญ
              </Button>
              <Button variant={unpaid || !members.length ? "line" : "ink"} onClick={() => setOpen({ kind: "invite" })}>
                ชวนครีเอเตอร์
              </Button>
            </>
          )
        }
      />

      <div className="mt-5 grid gap-3" aria-live="polite">
        {done && <p className="rounded-[12px] bg-n-50 px-4 py-3 text-[14.5px] font-medium">{done}</p>}
        {error && <Problem>{error}</Problem>}
        {unpaid > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <p className="text-[15.5px] font-semibold">
                จ้างแล้ว <span className="tnum">{unpaid}</span> คน ยังไม่ได้ชำระ
              </p>
              <p className="text-[14px] text-ink-2">งานเริ่มหลังเงินเข้า Safe Pay{unpaid > 1 && " จ่ายรวมครั้งเดียวหรือแยกทีละคนก็ได้"}</p>
            </div>
            <Button onClick={payAll}>{unpaid > 1 ? `ชำระทั้ง ${unpaid} คน` : "ชำระเงิน"}</Button>
          </div>
        )}
        {!ended && unpaid === 0 && (ready > 0 || toCheck > 0) && (
          <p className="text-[15px]">
            {ready > 0 && (
              <>
                <b className="tnum">{ready}</b> คนพร้อมรับงาน กดจ้างคนที่ใช่ได้เลย{" "}
              </>
            )}
            {toCheck > 0 && (
              <>
                <b className="tnum">{toCheck}</b> งานรอคุณตรวจ
              </>
            )}
          </p>
        )}
      </div>

      <section aria-label="ครีเอเตอร์ในแคมเปญ" className="mt-5">
        {members.length === 0 ? (
          <Empty
            title={ended ? "แคมเปญนี้จบแล้วโดยไม่ได้จ้างใคร" : "ยังไม่มีครีเอเตอร์ในแคมเปญ"}
            action={
              ended ? undefined : (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => setOpen({ kind: "invite" })}>ชวนครีเอเตอร์</Button>
                  <ButtonLink href="/employer/find" variant="line">
                    ให้ AI ช่วยหา
                  </ButtonLink>
                </div>
              )
            }
          >
            {accepting ? "ประกาศเปิดรับอยู่ คนที่สนใจจะขึ้นที่นี่เอง หรือจะชวนคนที่ชอบก่อนก็ได้" : "ชวนคนที่ชอบได้ทีละหลายคน หรือเปิดรับสมัครบนบอร์ดงาน"}
          </Empty>
        ) : (
          <Tracker campaign={c} members={members} onAction={(kind, m) => setOpen({ kind, m })} />
        )}
      </section>

      <section aria-labelledby="post-h" className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line-2 pt-6">
        <div className="min-w-0">
          <h2 id="post-h" className="text-[1.15rem] font-bold">
            รับสมัครบนบอร์ดงาน
          </h2>
          <p className="mt-1 text-[14.5px] text-ink-2">
            {accepting ? "เปิดรับอยู่ ครีเอเตอร์ที่ยื่นเข้ามาจะขึ้นในตารางนี้เอง" : ended ? "ปิดรับแล้ว" : "ปิดอยู่ มีเฉพาะคนที่คุณชวน"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.jobId && (
            <ButtonLink href={`/jobs/${c.jobId}`} variant="quiet">
              ดูประกาศ
            </ButtonLink>
          )}
          {!ended && (
            <Button variant="line" disabled={busy} onClick={() => void patch({ publish: !accepting }, accepting ? "ปิดรับสมัครแล้ว" : "เปิดรับสมัครบนบอร์ดงานแล้ว")}>
              {accepting ? "ปิดรับสมัคร" : "เปิดรับสมัคร"}
            </Button>
          )}
          {ended ? (
            <Button variant="line" disabled={busy} onClick={() => void patch({ status: "active" }, "เปิดแคมเปญอีกครั้งแล้ว")}>
              เปิดแคมเปญอีกครั้ง
            </Button>
          ) : (
            <Button variant="quiet" onClick={() => setOpen({ kind: "finish" })}>
              จบแคมเปญ
            </Button>
          )}
        </div>
      </section>

      <BriefSummary detail={detail} />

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
    <details className="mt-8 border-t border-line-2 pt-4" open={!hasBrief(b) || undefined}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[1.15rem] font-bold">บรีฟและเงื่อนไข</summary>
      {!hasBrief(b) && <p className="mt-1 text-[14.5px] text-ink-2">ยังไม่ได้เขียนบรีฟ กดแก้แคมเปญเพื่อเติม ครีเอเตอร์จะได้รู้ว่าต้องทำอะไร</p>}
      <dl className="mt-2 divide-y divide-line-2 border-y border-line-2 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="font-semibold">{k}</dt>
            <dd className="max-w-[68ch] whitespace-pre-line text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13.5px] text-ink-2">สร้างเมื่อ {thDate(c.createdAt)}</p>
    </details>
  );
}
