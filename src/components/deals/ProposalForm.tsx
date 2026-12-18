"use client";

/**
 * A creator's offer for a job post. Their profile goes with it, so a price and a date are enough; words
 * are welcome, with an AI first draft they edit before sending.
 */
import { useState } from "react";
import { api, ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { JobPost } from "@/lib/api/types";
import { FEES } from "@/lib/api/types";
import { baht, count } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, NumberInput, areaClass, Stepper, focusFirstInvalid } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Face, Verified } from "@/components/market/Cover";
import { followers } from "@/components/market/ServiceCard";
import { Facts } from "@/components/ui/Facts";
import { AiProblem } from "./shared";
import { useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";

/** the API's own limit */
const MIN_PRICE = 100;

interface Coached {
  message: string;
  sampleHook: string;
  suggestedPrice: number;
  suggestedDays: number;
}

/** shown instead of the offer form to an account without a published creator profile */
export function NeedProfile() {
  return (
    <>
      <p className="text-lg font-semibold">เปิดโปรไฟล์ครีเอเตอร์ก่อน แล้วค่อยยื่นข้อเสนอ</p>
      <p className="mt-1 text-sm text-ink-2">นายจ้างจะเปิดดูช่องและผลงานของคุณก่อนตัดสินใจ</p>
      <ButtonLink href="/hub/profile" className="mt-4 w-full">
        ไปที่โปรไฟล์ครีเอเตอร์
      </ButtonLink>
    </>
  );
}

/** what the employer opens beside the price: the creator's own profile */
function Attached() {
  const me = useSession((s) => s.creator);
  if (!me) return null;
  const reach = followers(me);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-n-100 px-4 py-3">
      <Face name={me.name} image={me.avatar} size={44} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-medium">
          <span className="truncate">{me.name}</span>
          {me.verified && <Verified />}
        </p>
        <Facts className="text-sm text-ink-2">
          {reach > 0 && `ผู้ติดตาม ${count(reach)}`}
          {me.completedOrders > 0 && `ส่งงานแล้ว ${me.completedOrders}`}
          {"แนบโปรไฟล์ให้แล้ว"}
        </Facts>
      </div>
    </div>
  );
}

export function ProposalForm({ job, bare, onSent }: { job: JobPost; /** the window around it carries the title */ bare?: boolean; onSent: () => void }) {
  const plan = useSession((s) => s.user?.plan);
  const refreshCredits = useSession((s) => s.refreshCredits);
  const barter = job.dealType === "barter";
  const [message, setMessage] = useState("");
  const [price, setPrice] = useState(job.fixedPrice ? String(job.fixedPrice) : barter && job.budgetMax <= 0 ? "0" : String(job.budgetMin || job.budgetMax || ""));
  const [days, setDays] = useState(5);
  const send = useSubmit();
  const [coaching, setCoaching] = useState(false);
  const [coached, setCoached] = useState<Coached | null>(null);
  /** what was typed before the AI wrote over it */
  const [before, setBefore] = useState<string | null>(null);
  const [aiErr, setAiErr] = useState<unknown>(null);
  const [needsProfile, setNeedsProfile] = useState(false);

  const p = Number(price) || 0;
  const feePct = plan === "pro" ? FEES.creatorProPct : FEES.creatorPct;
  // paid on top of the offer by the brand, less what Edity keeps of it
  const net = p - Math.round((p * feePct) / 100) + (job.editableHandoff ? FEES.editableHandoffCreatorThb : 0);
  const c = useChecks({
    price: p < MIN_PRICE && !(barter && p === 0) && `ราคาอย่างน้อย ${baht(MIN_PRICE)}`,
  });

  const coach = async () => {
    setCoaching(true);
    setAiErr(null);
    try {
      // whatever is already typed tells the AI the angle the creator wants
      const r = await api<Coached>("/v1/ai-tools/proposal-coach", { body: { jobId: job.id, angle: message.trim().slice(0, 400) } });
      setBefore(message.trim() ? message : null);
      setMessage(r.message);
      setCoached(r);
      void refreshCredits();
    } catch (e) {
      setAiErr(e);
    } finally {
      setCoaching(false);
    }
  };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    c.showAll();
    if (!c.ok) return focusFirstInvalid(e.currentTarget);
    await send.run(async () => {
      try {
        await api(`/v1/market/jobs/${job.id}/proposals`, { body: { message: message.trim(), price: p, days } });
      } catch (er) {
        // the server asks for a published creator profile (the session here can be a step behind)
        if (er instanceof ApiError && er.status === 403 && er.code === "profile") setNeedsProfile(true);
        throw er;
      }
      onSent();
    }, "leave");
  };
  if (needsProfile) return <NeedProfile />;
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4">
      {!bare && <h2 className="text-xl font-semibold">ยื่นข้อเสนอ</h2>}
      <Attached />
      <div className="grid grid-cols-2 gap-3">
        {job.fixedPrice ? (
          <div>
            <p className="text-sm font-medium">ค่าจ้าง</p>
            <p className="tnum mt-1.5 flex min-h-12 items-center text-2xl font-semibold">{baht(job.fixedPrice)}</p>
          </div>
        ) : (
          <Field label="ราคาที่เสนอ" {...c.field("price")}>
            <NumberInput {...c.input("price")} value={price} onChange={setPrice} suffix="บาท" placeholder="0" />
          </Field>
        )}
        <Field group label="ส่งร่างใน">
          <Stepper label="จำนวนวัน" unit="วัน" min={1} max={90} value={days} onChange={setDays} />
        </Field>
      </div>
      <Field label="ข้อความถึงแบรนด์" optional hint="คนดูของคุณเป็นใคร และจะเปิดคลิปแบบไหน">
        <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 2000))} rows={4} placeholder="เคยรีวิวสินค้าคล้ายกัน ช่องของฉันคนดูส่วนใหญ่เป็นใคร จะถ่ายแบบไหน" className={areaClass} />
      </Field>
      <div>
        <Button variant="line" size="sm" onClick={() => void coach()} busy={coaching} disabled={send.busy}>
          ให้ AI ร่างให้
        </Button>
        <p className="mt-1.5 text-sm text-ink-2">AI อ่านประกาศกับโปรไฟล์ของคุณ ใช้เครดิตตามจริง แล้วคุณแก้ก่อนส่งได้</p>
        <AiProblem error={aiErr} className="mt-2" />
      </div>
      {coached && (
        <div className="rounded-2xl bg-sky-tint px-4 py-3 text-sm">
          {coached.sampleHook && (
            <p>
              <b className="font-medium">ประโยคเปิดคลิปที่ลองใช้ได้</b>
              <span className="mt-0.5 block">“{coached.sampleHook}”</span>
            </p>
          )}
          {!job.fixedPrice && coached.suggestedPrice >= MIN_PRICE && coached.suggestedPrice !== p && (
            <button type="button" onClick={() => setPrice(String(Math.round(coached.suggestedPrice)))} className="mt-1 inline-flex min-h-11 items-center font-medium text-sky-ink underline underline-offset-4">
              ใช้ราคาที่ AI แนะนำ {baht(coached.suggestedPrice)}
            </button>
          )}
          {before !== null && (
            <button
              type="button"
              onClick={() => {
                setMessage(before);
                setBefore(null);
              }}
              className="block min-h-11 font-medium text-sky-ink underline underline-offset-4"
            >
              เอาข้อความเดิมของฉันกลับมา
            </button>
          )}
        </div>
      )}
      {job.fixedPrice && <p className="text-sm text-ink-2">แบรนด์จ่ายล่วงหน้าไว้แล้ว ค่าจ้างเท่ากันทุกคน ถ้าแบรนด์รับข้อเสนอ งานเริ่มทันที</p>}
      {p > 0 && (
        <p className="text-sm text-ink-2">
          คุณจะได้รับ <b className="tnum text-lg font-semibold text-ink">{baht(net)}</b> หลังหักค่าบริการ {feePct}%
          {job.editableHandoff && <> รวมค่าไฟล์โปรเจกต์ {baht(FEES.editableHandoffCreatorThb)}</>}
        </p>
      )}
      <Problem>{send.error}</Problem>
      <Button type="submit" size="lg" {...send.button}>
        ส่งข้อเสนอ
      </Button>
    </form>
  );
}
