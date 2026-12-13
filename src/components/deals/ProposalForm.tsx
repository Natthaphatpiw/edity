"use client";

/** A creator's offer for a job post, with an AI first draft they edit before sending. */
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { JobPost } from "@/lib/api/types";
import { FEES } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, NumberInput, areaClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { AiProblem } from "./shared";

/** the API's own limits */
const MIN_MESSAGE = 30;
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
      <p className="font-semibold">เปิดโปรไฟล์ครีเอเตอร์ก่อน แล้วค่อยยื่นข้อเสนอ</p>
      <p className="mt-1 text-[14px] text-ink-2">นายจ้างจะเปิดดูช่องและผลงานของคุณก่อนตัดสินใจ</p>
      <ButtonLink href="/hub/profile" variant="line" className="mt-3 w-full">
        ไปที่โปรไฟล์ครีเอเตอร์
      </ButtonLink>
    </>
  );
}

export function ProposalForm({ job, onSent }: { job: JobPost; onSent: () => void }) {
  const plan = useSession((s) => s.user?.plan);
  const refreshCredits = useSession((s) => s.refreshCredits);
  const barter = job.dealType === "barter";
  const [message, setMessage] = useState("");
  const [price, setPrice] = useState(job.fixedPrice ? String(job.fixedPrice) : barter && job.budgetMax <= 0 ? "0" : String(job.budgetMin || job.budgetMax || ""));
  const [days, setDays] = useState("5");
  const [busy, setBusy] = useState(false);
  const [coaching, setCoaching] = useState(false);
  const [coached, setCoached] = useState<Coached | null>(null);
  /** what was typed before the AI wrote over it */
  const [before, setBefore] = useState<string | null>(null);
  const [aiErr, setAiErr] = useState<unknown>(null);
  const [err, setErr] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);

  const p = Number(price) || 0;
  const feePct = plan === "pro" ? FEES.creatorProPct : FEES.creatorPct;
  // paid on top of the offer by the brand, less what Edity keeps of it
  const net = p - Math.round((p * feePct) / 100) + (job.editableHandoff ? FEES.editableHandoffCreatorThb : 0);
  const typed = message.trim().length;
  const priceOk = p >= MIN_PRICE || (barter && p === 0);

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
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api(`/v1/market/jobs/${job.id}/proposals`, { body: { message: message.trim(), price: p, days: Math.min(90, Math.max(1, Number(days) || 1)) } });
      onSent();
    } catch (er) {
      // the server asks for a published creator profile (the session here can be a step behind)
      if (er instanceof ApiError && er.status === 403 && er.code === "profile") setNeedsProfile(true);
      else setErr((er as Error).message);
      setBusy(false);
    }
  };
  if (needsProfile) return <NeedProfile />;
  return (
    <form onSubmit={submit} className="grid gap-4">
      <h2 className="text-[16px] font-semibold">ยื่นข้อเสนอ</h2>
      <Field label="จะทำงานนี้ยังไง" hint={typed > 0 && typed < MIN_MESSAGE ? `อีก ${MIN_MESSAGE - typed} ตัวอักษร` : "คนดูของคุณเป็นใคร และจะเปิดคลิปแบบไหน"}>
        <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 2000))} rows={6} placeholder="เคยรีวิวสินค้าคล้ายกัน ช่องของฉันคนดูส่วนใหญ่เป็นใคร จะถ่ายแบบไหน" className={areaClass} />
      </Field>
      <div>
        <Button variant="line" size="sm" onClick={() => void coach()} disabled={coaching || busy}>
          <Sparkles size={14} aria-hidden /> {coaching ? "กำลังเขียน…" : "ให้ AI ร่างให้"}
        </Button>
        <p className="mt-1.5 text-[13px] text-ink-2">AI อ่านประกาศกับโปรไฟล์ของคุณ ใช้เครดิตตามจริง แล้วคุณแก้ก่อนส่งได้</p>
        <AiProblem error={aiErr} className="mt-2" />
      </div>
      {coached && (
        <div className="rounded-[12px] bg-sky-tint px-3.5 py-3 text-[14px] leading-relaxed">
          {coached.sampleHook && (
            <p>
              <b className="font-semibold">ประโยคเปิดคลิปที่ลองใช้ได้</b>
              <span className="mt-0.5 block">“{coached.sampleHook}”</span>
            </p>
          )}
          {!job.fixedPrice && coached.suggestedPrice >= MIN_PRICE && coached.suggestedPrice !== p && (
            <button type="button" onClick={() => setPrice(String(Math.round(coached.suggestedPrice)))} className="mt-1 inline-flex min-h-10 items-center font-semibold text-sky-ink underline underline-offset-4">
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
              className="block min-h-10 font-semibold text-sky-ink underline underline-offset-4"
            >
              เอาข้อความเดิมของฉันกลับมา
            </button>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {job.fixedPrice ? (
          <div>
            <p className="text-[14px] font-semibold">ค่าจ้าง</p>
            <p className="tnum mt-1.5 flex min-h-11 items-center text-[17px] font-semibold">{baht(job.fixedPrice)}</p>
          </div>
        ) : (
          <Field label="ราคาที่เสนอ">
            <NumberInput value={price} onChange={setPrice} suffix="บาท" placeholder="0" />
          </Field>
        )}
        <Field label="ส่งร่างใน">
          <NumberInput value={days} onChange={(v) => setDays(v === "" ? "" : String(Math.min(90, Number(v))))} suffix="วัน" />
        </Field>
      </div>
      {job.fixedPrice && <p className="text-[14px] text-ink-2">แบรนด์จ่ายล่วงหน้าไว้แล้ว ค่าจ้างเท่ากันทุกคน ถ้าแบรนด์รับข้อเสนอ งานเริ่มทันที</p>}
      {p > 0 && (
        <p className="text-[14px] text-ink-2">
          คุณจะได้รับ <b className="tnum font-semibold text-ink">{baht(net)}</b> หลังหักค่าบริการ {feePct}%
          {job.editableHandoff && <> รวมค่าไฟล์โปรเจกต์ {baht(FEES.editableHandoffCreatorThb)}</>}
        </p>
      )}
      {!priceOk && price !== "" && <p className="text-[14px] text-bad">ราคาอย่างน้อย {baht(MIN_PRICE)}</p>}
      <Problem>{err}</Problem>
      <Button type="submit" disabled={busy || typed < MIN_MESSAGE || !priceOk}>
        {busy ? "กำลังส่ง…" : "ส่งข้อเสนอ"}
      </Button>
    </form>
  );
}
