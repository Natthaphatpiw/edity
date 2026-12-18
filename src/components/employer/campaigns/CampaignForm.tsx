"use client";

/**
 * A campaign in three short steps: what it is, the brief, then money and dates. Also edits one.
 * What each creator costs stays in view the whole way: beside the form, or in the bar of a phone.
 */
import { useEffect, useRef, useState } from "react";
import { api, needsPlan } from "@/lib/api/client";
import { AD_RIGHTS_DAYS, CAMPAIGN_GOALS, FEES, type Campaign, type CampaignGoal, type MarketCategory, type Platform, type UgcPackDef, type UgcPackOrder } from "@/lib/api/types";
import { baht, cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, Pair } from "@/components/ui/Card";
import { Dash } from "@/components/ui/Marks";
import { chipClass, Options } from "@/components/ui/Pick";
import { SaveBar } from "@/components/ui/SaveBar";
import { areaClass, Chips, Dropdown, Field, focusFirstInvalid, Group, inputClass, NumberInput, Switch } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { PRODUCT_OPTIONS, PLATFORM_OPTIONS } from "../controls";
import { PlanLimit, type EmployerPlanState } from "../plan-state";
import { bodyOf, checkDraft, costOf, draftOf, GOAL_HELP, RIGHTS_LABEL, STEP_OF, type CampaignDraft, type DraftErrors } from "./model";
import { SmartBrief } from "./SmartBrief";

const STEPS = ["สินค้าและรูปแบบงาน", "บรีฟ", "ค่าจ้างและเวลา"] as const;
const GOALS = Object.entries(CAMPAIGN_GOALS) as [CampaignGoal, string][];
const RIGHTS = AD_RIGHTS_DAYS.map((d) => [String(d), RIGHTS_LABEL[d]] as const);

export function CampaignForm({
  campaign,
  pack,
  plan,
  category,
  onDone,
  onCancel,
}: {
  campaign?: Campaign;
  /** a paid pack this campaign runs on: it fixes the price, the rights and the number of clips */
  pack?: { order?: Pick<UgcPackOrder, "id" | "clipsTotal">; def: UgcPackDef };
  plan: EmployerPlanState;
  category?: MarketCategory;
  /** `askedAgain`: creators whose yes was for the old terms */
  onDone: (c: Campaign, askedAgain: number) => void;
  onCancel: () => void;
}) {
  const info = plan.plans[plan.plan];
  const max = Math.max(info.maxCreatorsPerCampaign, campaign?.creatorsWanted ?? 0);
  const [d, setD] = useState<CampaignDraft>(() =>
    draftOf(campaign, {
      ...(!campaign && category ? { category } : {}),
      ...(pack ? { goal: "ugc_ads", budget: String(pack.def.creatorThb), wanted: String(pack.order?.clipsTotal ?? pack.def.clips), sparkAdsDays: pack.def.adDays, editableHandoff: pack.def.editableHandoff } : {}),
    }),
  );
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const why = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLOListElement>(null);

  // a phone keeps the button in a floating bar, so bring the reason it stopped into view above that bar
  useEffect(() => {
    if (error || limit) why.current?.scrollIntoView({ block: window.matchMedia("(min-width: 896px)").matches ? "nearest" : "center" });
  }, [error, limit]);

  const put = (p: Partial<CampaignDraft>) => {
    setD((x) => ({ ...x, ...p }));
    const touched = Object.keys(p);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !touched.includes(k))));
  };
  const go = (n: number) => {
    setStep(n);
    window.scrollTo({ top: 0 });
    // the steps scroll sideways on a phone, so the one you are on comes into view
    steps.current?.children[n]?.scrollIntoView({ inline: "center", block: "nearest" });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const all = checkDraft(d, max, pack?.def);
    const last = step === STEPS.length - 1 || !!campaign;
    // on the way forward only this step has to be right; the last button checks everything
    const found = Object.fromEntries(Object.entries(all).filter(([k]) => last || STEP_OF[k as keyof DraftErrors] === step)) as DraftErrors;
    setErrors(found);
    const first = (Object.keys(found) as (keyof DraftErrors)[]).map((k) => STEP_OF[k]).sort()[0];
    if (first !== undefined) {
      if (first !== step) go(first);
      focusFirstInvalid(form.current);
      return;
    }
    if (!last) return go(step + 1);
    setBusy(true);
    setError(null);
    setLimit(null);
    try {
      const r = campaign
        ? await api<{ campaign: Campaign; askedAgain?: number }>(`/v1/employer/campaigns/${campaign.id}`, { method: "PATCH", body: bodyOf(d) })
        : await api<{ campaign: Campaign; askedAgain?: number }>("/v1/employer/campaigns", { body: { ...bodyOf(d), publish: d.publish, ...(pack?.order ? { packOrderId: pack.order.id } : {}) } });
      onDone(r.campaign, r.askedAgain ?? 0);
    } catch (er) {
      if (needsPlan(er)) setLimit((er as Error).message);
      else setError((er as Error).message);
      setBusy(false);
    }
  };

  const price = Number(d.budget) || 0;
  const wanted = Number(d.wanted) || 0;
  const cost = costOf(price, d.editableHandoff, info.buyerFeePct);

  const back = (
    <Button variant="quiet" onClick={step === 0 || campaign ? onCancel : () => go(step - 1)} disabled={busy}>
      {step === 0 || campaign ? "ยกเลิก" : "ย้อนกลับ"}
    </Button>
  );
  const ahead = campaign && step < STEPS.length - 1 && (
    <Button variant="line" onClick={() => go(step + 1)} disabled={busy}>
      ขั้นต่อไป
    </Button>
  );
  const send = (
    <Button type="submit" disabled={busy}>
      {busy ? "กำลังบันทึก" : campaign ? "บันทึกการแก้ไข" : step < STEPS.length - 1 ? "ต่อไป" : "สร้างแคมเปญ"}
    </Button>
  );

  return (
    <Page>
      <PageHead
        title={campaign ? "แก้แคมเปญ" : "สร้างแคมเปญ"}
        sub={
          campaign
            ? "งานที่จ้างไปแล้วยังใช้เงื่อนไขเดิม ถ้าแก้ค่าจ้าง กำหนดส่ง หรือข้อตกลง คนที่ตอบรับไว้แต่ยังไม่ได้จ้างจะถูกถามใหม่"
            : pack
              ? `ใช้${pack.def.name}ที่ซื้อไว้ ค่าจ้างและสิทธิ์ยิงแอดเป็นไปตามแพ็ก เหลือแค่เขียนบรีฟ`
              : "บรีฟเดียว จ้างครีเอเตอร์ได้หลายคน แล้วตามงานทุกคนในหน้าเดียว"
        }
      />

      <div className="no-scrollbar -mx-4 mt-4 overflow-x-auto px-4 py-1.5 sm:-mx-6 sm:px-6">
        <ol ref={steps} className="flex gap-1.5" aria-label="ขั้นตอน">
          {STEPS.map((s, i) => (
            <li key={s} className="shrink-0">
              <button
                type="button"
                // going back is always open; going ahead goes through the button at the bottom
                disabled={!campaign && i > step}
                aria-current={i === step ? "step" : undefined}
                onClick={() => go(i)}
                className={chipClass(i === step, "!pl-2 text-[0.9375rem] disabled:!opacity-70")}
              >
                <span className={cn("tnum grid size-7 place-items-center rounded-full text-sm font-semibold", i === step ? "bg-white text-ink" : "bg-n-100")}>{i + 1}</span>
                {s}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <form ref={form} onSubmit={submit} noValidate className="mt-3 [&_[aria-invalid=true]]:scroll-mt-40 flex flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0">
          {step === 0 && (
            <Group title="อยากได้งานแบบไหน">
              <Field label="ชื่อสินค้า" error={errors.product}>
                <input value={d.product} onChange={(e) => put({ product: e.target.value })} maxLength={120} aria-invalid={!!errors.product} placeholder="เช่น สบู่สมุนไพรบ้านสวน" className={inputClass} />
              </Field>
              <Field label="ชื่อแคมเปญ" hint="ครีเอเตอร์เห็นชื่อนี้ในคำชวนและบนบอร์ดงาน" error={errors.title}>
                <input value={d.title} onChange={(e) => put({ title: e.target.value })} maxLength={120} aria-invalid={!!errors.title} placeholder="เช่น รีวิวสบู่สมุนไพร ใช้จริง 7 วัน" className={inputClass} />
              </Field>
              {plan.plan === "agency" && (
                <Field label="แบรนด์ของลูกค้า" hint="ขึ้นแทนชื่อคุณในแคมเปญนี้ เว้นว่างไว้จะใช้ชื่อในข้อมูลนายจ้าง" optional>
                  <input value={d.brandName} onChange={(e) => put({ brandName: e.target.value })} maxLength={60} className={inputClass} />
                </Field>
              )}
              {!pack && (
                <div>
                  <p className="text-sm font-medium">รูปแบบงาน</p>
                  <Options<CampaignGoal> className="mt-1.5 [&>button]:flex [&>button]:flex-col" label="รูปแบบงาน" value={d.goal} onChange={(goal) => put({ goal })} options={GOALS.map(([key, title]) => ({ key, title, text: GOAL_HELP[key] }))} />
                </div>
              )}
              <Field label="หมวดสินค้า">
                <Dropdown value={d.category} onChange={(v) => put({ category: v })} options={PRODUCT_OPTIONS} />
              </Field>
              <div data-invalid={errors.platforms ? "" : undefined}>
                <p className="text-sm font-medium">ช่องทาง</p>
                <div className="mt-1.5">
                  <Chips<Platform> options={PLATFORM_OPTIONS} value={d.platforms} onChange={(platforms) => put({ platforms })} max={4} label="ช่องทาง" />
                </div>
                {errors.platforms && (
                  <p role="alert" className="mt-1 text-sm text-bad">
                    {errors.platforms}
                  </p>
                )}
              </div>
            </Group>
          )}

          {step === 1 && (
            <Group title="บอกครีเอเตอร์ว่าต้องทำอะไร" sub="บรีฟนี้ตามไปถึงห้องงานของครีเอเตอร์ทุกคน เขียนสั้นและเจาะจงได้ผลกว่าเขียนยาว">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button variant="sky" onClick={() => setAi(true)}>
                  ให้ AI ร่างให้
                </Button>
                <p className="text-sm text-ink-2">หรือกรอกเองด้านล่าง</p>
              </div>
              {warnings.length > 0 && (
                <div className="rounded-2xl bg-warn-tint px-4 py-3 text-sm">
                  <p className="font-medium">AI เตือนเรื่องที่ควรระวัง</p>
                  <ul className="mt-1.5 grid gap-1">
                    {warnings.map((w) => (
                      <li key={w} className="flex gap-2.5">
                        <Dash />
                        <span className="min-w-0">{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Field label="จุดขายที่ต้องพูด" hint="บรรทัดละข้อ เรียงจากสำคัญที่สุด" error={errors.points}>
                <textarea value={d.points} onChange={(e) => put({ points: e.target.value })} rows={4} maxLength={2000} aria-invalid={!!errors.points} placeholder={"ไม่มีน้ำหอม\nก้อนหนึ่งใช้ได้ราวหนึ่งเดือน"} className={areaClass} />
              </Field>
              <Field label="คำหรือคำอ้างที่ห้ามใช้" hint="บรรทัดละข้อ โดยเฉพาะสินค้าที่ อย. ดูแล" optional>
                <textarea value={d.banned} onChange={(e) => put({ banned: e.target.value })} rows={3} maxLength={2000} placeholder={"รักษาสิว\nขาวใน 7 วัน"} className={areaClass} />
              </Field>
              <Field label="ต้องเห็นอะไรในคลิป" optional>
                <input value={d.mustShow} onChange={(e) => put({ mustShow: e.target.value })} maxLength={300} placeholder="เช่น ฉลากหน้ากล่อง และเนื้อสบู่ตอนขึ้นฟอง" className={inputClass} />
              </Field>
              <Field label="ความยาวคลิป" hint="เว้นว่างไว้ให้ครีเอเตอร์เลือกเอง" optional className="max-w-[220px]">
                <NumberInput value={d.lengthSec} onChange={(lengthSec) => put({ lengthSec })} suffix="วินาที" placeholder="เช่น 30" />
              </Field>
              <Field label="รายละเอียดอื่น" optional count={`${d.extra.length}/2000`}>
                <textarea value={d.extra} onChange={(e) => put({ extra: e.target.value })} rows={6} maxLength={2000} placeholder="โทนคลิป ตัวอย่างที่ชอบ หรือสิ่งที่อยากให้เลี่ยง" className={areaClass} />
              </Field>
              <Switch checked={d.evergreen} onChange={(evergreen) => put({ evergreen })} label="ใช้ได้นาน" sub="ไม่พูดถึงโปรโมชันหรือวันที่ คลิปจะได้ไม่หมดอายุ" />
              <Switch checked={d.threeHooks} onChange={(threeHooks) => put({ threeHooks })} label="ขอแบบเปิดคลิป 3 แบบ" sub="เรื่องเดียวกัน เปิด 3 แบบ รวม 3 ไฟล์ เอาไว้ลองว่าแบบไหนคนหยุดดู" />
            </Group>
          )}

          {step === 2 && (
            <Group title="ค่าจ้าง สิทธิ์ และเวลา">
              {!pack && (
                <>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <Field label={d.goal === "barter" ? "เงินเพิ่มต่อคน" : "ค่าจ้างต่อคน"} hint="ครีเอเตอร์เสนอราคาอื่นได้ คุณเลือกว่าจะจ้างใคร" error={errors.budget} optional={d.goal === "barter"}>
                      <NumberInput value={d.budget} onChange={(budget) => put({ budget })} suffix="บาท" placeholder="เช่น 1,500" aria-invalid={!!errors.budget} />
                    </Field>
                    <Field label="อยากได้กี่คน" error={errors.wanted} hint={`แพ็กเกจ${info.name}ได้ไม่เกิน ${info.maxCreatorsPerCampaign} คน`}>
                      <NumberInput value={d.wanted} onChange={(v) => put({ wanted: v })} suffix="คน" aria-invalid={!!errors.wanted} />
                    </Field>
                  </div>
                  <div>
                    <p className="text-sm font-medium">สิทธิ์เอาคลิปไปยิงแอด</p>
                    <p className="mt-0.5 text-sm text-ink-2">เขียนลงข้อตกลงของทุกงานให้เอง ครีเอเตอร์มักคิดค่าจ้างเพิ่มตามจำนวนวัน</p>
                    <div className="mt-1.5">
                      <Chips options={RIGHTS} value={[String(d.sparkAdsDays)]} onChange={(v) => put({ sparkAdsDays: Number(v[0] ?? 0) })} single label="สิทธิ์ยิงแอด" />
                    </div>
                  </div>
                  <Switch checked={d.editableHandoff} onChange={(editableHandoff) => put({ editableHandoff })} label={`ขอไฟล์โปรเจกต์ไปแก้ต่อ (${baht(FEES.editableHandoffThb)} ต่อคน)`} sub="เปิดใน Edity แล้วเปลี่ยนข้อความหรือตัดใหม่เองได้" />
                </>
              )}
              <Field label="ส่งร่างแรกภายใน" error={errors.days} hint={d.sendsProduct ? "นับจากวันที่ครีเอเตอร์ได้รับสินค้า" : "นับจากวันที่เริ่มงาน"} className="max-w-[220px]">
                <NumberInput value={d.days} onChange={(days) => put({ days })} suffix="วัน" aria-invalid={!!errors.days} />
              </Field>
              <Switch checked={d.sendsProduct} onChange={(sendsProduct) => put({ sendsProduct })} label="ส่งสินค้าให้ครีเอเตอร์" sub="ใส่เลขพัสดุของแต่ละคนได้ในหน้าแคมเปญหลังจ้าง" />
              <Field label="ข้อตกลงเพิ่มเติม" hint="รอบแก้ การจ่ายเงิน และสิทธิ์ยิงแอดมีในข้อตกลงมาตรฐานแล้ว" optional>
                <textarea value={d.agreementText} onChange={(e) => put({ agreementText: e.target.value })} rows={3} maxLength={3000} placeholder="เช่น ไม่ต้องคืนสินค้า" className={areaClass} />
              </Field>
              {!campaign && <Switch checked={d.publish} onChange={(publish) => put({ publish })} label="เปิดรับสมัครบนบอร์ดงานด้วย" sub="ครีเอเตอร์ที่สนใจยื่นเข้ามาเอง ไม่มีค่าลงประกาศ ปิดรับเมื่อไรก็ได้" />}
            </Group>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:sticky lg:top-28 low:static">
          <Card as="aside" tone="sky" aria-labelledby="sum-h">
            <h2 id="sum-h" className={cn("line-clamp-3 text-xl font-semibold", !d.title.trim() && "text-ink-2")}>
              {d.title.trim() || "แคมเปญของคุณ"}
            </h2>
            <dl className="mt-3 divide-y divide-line">
              <Pair name="รูปแบบงาน">{CAMPAIGN_GOALS[d.goal]}</Pair>
              {pack ? (
                <>
                  <Pair name="จำนวนคลิป">{pack.order?.clipsTotal ?? pack.def.clips} คลิป</Pair>
                  <Pair name="ครีเอเตอร์ได้รับข้อเสนอ">{baht(pack.def.creatorThb)} ต่อคลิป</Pair>
                  <Pair name="สิทธิ์ยิงแอด">{RIGHTS_LABEL[pack.def.adDays] ?? `${pack.def.adDays} วัน`}</Pair>
                  <Pair name="ไฟล์โปรเจกต์ไปแก้ต่อ">{pack.def.editableHandoff ? "ได้" : "ไม่รวม"}</Pair>
                </>
              ) : (
                <>
                  <Pair name="อยากได้กี่คน">{wanted} คน</Pair>
                  <Pair name={d.goal === "barter" ? "เงินเพิ่มต่อคน" : "ค่าจ้างต่อคน"}>{price > 0 ? baht(price) : d.goal === "barter" ? "ไม่มี" : "ยังไม่ได้ใส่"}</Pair>
                  {price > 0 && cost.handoff > 0 && <Pair name="ไฟล์โปรเจกต์">{baht(cost.handoff)}</Pair>}
                  {price > 0 && <Pair name={`ค่าบริการ ${info.buyerFeePct}%`}>{baht(cost.fee)}</Pair>}
                  {price > 0 && (
                    <Pair name="คุณจ่ายต่อคน" strong>
                      <span className="text-2xl">{baht(cost.total)}</span>
                    </Pair>
                  )}
                </>
              )}
            </dl>
            {!pack && price > 0 && wanted > 1 && (
              <p className="mt-2 text-sm text-n-700">
                ถ้าจ้างครบ <span className="tnum">{wanted}</span> คน ประมาณ <span className="tnum">{baht(cost.total * wanted)}</span> จ่ายเฉพาะคนที่กดจ้างจริง ครีเอเตอร์อาจเสนอราคาอื่นมาได้
              </p>
            )}
            <div className="mt-5 grid gap-1.5 max-lg:hidden">
              {send}
              {ahead}
              {back}
            </div>
          </Card>
          <div ref={why} className="scroll-mb-32 scroll-mt-28 empty:hidden">
            {limit && <PlanLimit message={limit} onUpgraded={() => setLimit(null)} />}
            <Problem>{error}</Problem>
          </div>
        </div>

        <SaveBar className="lg:hidden">
          {!pack && price > 0 && (
            <p className={cn("min-w-0 flex-1 pl-2 text-xs text-ink-2 sm:pl-0", campaign && "max-sm:hidden")}>
              คุณจ่ายต่อคน
              <span className="tnum block text-base font-semibold text-ink">{baht(cost.total)}</span>
            </p>
          )}
          <span className="ml-auto flex items-center gap-1.5 max-sm:[&>button]:!px-4">
            {back}
            {ahead}
            {send}
          </span>
        </SaveBar>
      </form>

      {ai && (
        <SmartBrief
          draft={d}
          fixedPrice={!!pack}
          onClose={() => setAi(false)}
          onUse={(p, w) => {
            put(p);
            setWarnings(w);
            setAi(false);
          }}
        />
      )}
    </Page>
  );
}
