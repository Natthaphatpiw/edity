"use client";

/**
 * /employer/jobs/new: one post, as a structured brief. What is typed here is what the creator's
 * checklist, the brand's own review and the AI that cuts the clip read later.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CampaignGoal, DealType, EmployerPlanId, EmployerPlanInfo, EmployerProfile, JobPost, MarketCategory, Platform, SmartBriefDraft } from "@/lib/api/types";
import { DEAL_TYPES, FEES, PLATFORMS } from "@/lib/api/types";
import { PRODUCT_OPTIONS } from "@/components/employer/controls";
import { EMPTY_BRIEF, type StructuredBrief } from "@/lib/market/brief";
import { JOB_GOAL } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, Pair } from "@/components/ui/Card";
import { Options } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { Select } from "@/components/market/HireBrowse";
import { Chips, Empty, Field, Group, NumberInput, Switch, areaClass, focusFirstInvalid, inputClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { AdRightsPicker, AiProblem, ComplianceHints, EVERGREEN_LABEL, EVERGREEN_SUB, RUSH_DAYS, THREE_HOOKS_LABEL, THREE_HOOKS_SUB } from "./shared";

const GOALS = Object.entries(JOB_GOAL) as [CampaignGoal, (typeof JOB_GOAL)[CampaignGoal]][];
const PLATFORM_OPTIONS = Object.entries(PLATFORMS) as [Platform, string][];
const LENGTHS = [
  ["0", "แล้วแต่ครีเอเตอร์"],
  ["15", "15 วินาที"],
  ["30", "30 วินาที"],
  ["45", "45 วินาที"],
  ["60", "60 วินาที"],
  ["90", "90 วินาที"],
] as const;
/** what the money fields mean for each way of paying */
const BUDGET_HINT: Record<DealType, string> = {
  paid: "ค่าจ้างต่อครีเอเตอร์ 1 คน ครีเอเตอร์จะเสนอราคาในช่วงนี้",
  affiliate: "ถ้าจ่ายเฉพาะค่าคอม ใส่ 0 ได้ แล้วบอกอัตราค่าคอมในรายละเอียด",
  barter: "ถ้าให้เฉพาะสินค้า ใส่ 0 ได้",
  retainer: "ค่าจ้างต่อเดือน ต่อครีเอเตอร์ 1 คน",
};
const FREE_TEXT_LIMIT = 300;

type JobField = "brandName" | "product" | "title" | "body" | "platforms" | "budget" | "referenceUrl" | "due" | "deliverables";
/** YYYY-MM-DD on the visitor's own calendar (toISOString would give the UTC day, a day behind before 07:00 in Thailand) */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayFromNow = (days: number) => localDay(new Date(Date.now() + days * 864e5));
const lines = (s: string, max: number, each = FREE_TEXT_LIMIT) =>
  s
    .split("\n")
    .map((x) => x.trim().slice(0, each))
    .filter(Boolean)
    .slice(0, max);

const blank = () => ({
  brandName: "",
  goal: "organic" as CampaignGoal,
  product: "",
  sellingPoints: "",
  bannedClaims: "",
  mustShow: "",
  lengthSec: 0,
  title: "",
  body: "",
  category: "beauty" as MarketCategory,
  platforms: ["tiktok"] as Platform[],
  referenceUrl: "",
  retainer: false,
  budgetMin: "",
  budgetMax: "",
  creatorsWanted: "1",
  followerMin: "",
  due: dayFromNow(14),
  usageRights: "",
  sendsProduct: false,
  deliverables: "คลิปแนวตั้ง 1 คลิป",
  evergreen: false,
  threeHooks: false,
  sparkAdsDays: 0,
  editableHandoff: false,
  agreementText: "",
});
type Form = ReturnType<typeof blank>;

export function JobNew() {
  const user = useSession((s) => s.user);
  const ready = useSession((s) => s.ready);
  if (ready && !user)
    return (
      <Page narrow>
        <PageHead title="ลงประกาศงาน" />
        <div className="mt-5">
          <Empty icon="megaphone" title="เข้าสู่ระบบก่อน แล้วกลับมาลงประกาศได้เลย" action={<ButtonLink href={signInHref("/employer/jobs/new")}>เข้าสู่ระบบ</ButtonLink>} />
        </div>
      </Page>
    );
  return <JobForm />;
}

function JobForm() {
  const userId = useSession((s) => s.user?.id);
  const refreshCredits = useSession((s) => s.refreshCredits);
  const router = useRouter();
  const root = useRef<HTMLFormElement>(null);
  // an account that already has an employer profile posts under that name
  const profile = useApi<{ employer?: EmployerProfile }>(userId ? "/v1/employer/profile" : null, [userId]);
  const employer = profile.data?.employer;
  const plan = useApi<{ plan: EmployerPlanId; plans: Record<EmployerPlanId, EmployerPlanInfo> }>(userId ? "/v1/employer/plan" : null, [userId]).data;
  const feePct = plan?.plans[plan.plan]?.buyerFeePct ?? FEES.buyerPct;

  const [today] = useState(() => dayFromNow(0));
  const [rushDay] = useState(() => dayFromNow(RUSH_DAYS));
  const [f, setF] = useState<Form>(blank);
  const [draft, setDraft] = useState<SmartBriefDraft | null>(null);
  /** the form as it was before the AI filled it in */
  const [before, setBefore] = useState<Form | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [aiErr, setAiErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bad, setBad] = useState<Partial<Record<JobField, string>>>({});
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    const field = (k === "budgetMin" || k === "budgetMax" ? "budget" : k) as JobField;
    if (bad[field]) setBad((b) => ({ ...b, [field]: undefined }));
  };

  // the kind of work already says how it is paid; only paid work can also be monthly
  const dealType: DealType = f.goal === "affiliate" ? "affiliate" : f.goal === "barter" ? "barter" : f.retainer ? "retainer" : "paid";
  const pickGoal = (goal: CampaignGoal) => {
    setF((x) => ({
      ...x,
      goal,
      // a product swap always means sending the product
      sendsProduct: goal === "barter" ? true : x.sendsProduct,
      // a clip made for ads is no use without the right to run it
      sparkAdsDays: goal === "ugc_ads" && x.sparkAdsDays === 0 ? 30 : x.sparkAdsDays,
    }));
    setBad((b) => ({ ...b, budget: undefined }));
  };

  const writeDraft = async () => {
    if (f.product.trim().length < 2) {
      setBad((b) => ({ ...b, product: "ใส่ชื่อสินค้าก่อน AI จะได้เขียนถูก" }));
      focusFirstInvalid(root.current);
      return;
    }
    setDrafting(true);
    setAiErr(null);
    try {
      const r = await api<{ draft: SmartBriefDraft }>("/v1/ai-tools/smart-brief", {
        body: {
          productName: f.product.trim(),
          goal: f.goal,
          category: f.category,
          keyPoints: lines(f.sellingPoints, 20).join(", "),
          evergreen: f.evergreen,
          threeHooks: f.threeHooks,
          sparkAdsDays: f.sparkAdsDays,
          editableHandoff: f.editableHandoff,
        },
      });
      setBefore(f);
      setDraft(r.draft);
      setBad({});
      setF((x) => ({
        ...x,
        title: r.draft.title.slice(0, 100),
        body: r.draft.body.slice(0, 1500),
        deliverables: r.draft.deliverables.join("\n") || x.deliverables,
      }));
      void refreshCredits();
    } catch (e) {
      setAiErr(e);
    } finally {
      setDrafting(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const min = Number(f.budgetMin) || 0;
    const max = Number(f.budgetMax) || 0;
    let referenceUrl = f.referenceUrl.trim();
    if (referenceUrl && !/^https?:\/\//i.test(referenceUrl)) referenceUrl = `https://${referenceUrl}`;
    const b: typeof bad = {};
    if (!employer && f.brandName.trim().length < 2) b.brandName = "ใส่ชื่อร้านหรือแบรนด์ อย่างน้อย 2 ตัวอักษร";
    if (f.product.trim().length < 2) b.product = "ใส่ชื่อสินค้าหรือบริการ";
    if (f.title.trim().length < 8) b.title = "หัวข้อสั้นไป เขียนอย่างน้อย 8 ตัวอักษร ให้รู้ว่าหาครีเอเตอร์ทำอะไร";
    if (f.body.trim().length < 20) b.body = "เล่าเพิ่มอีกนิด อย่างน้อย 20 ตัวอักษร";
    if (!f.platforms.length) b.platforms = "เลือกอย่างน้อย 1 ช่องทาง";
    if (!lines(f.deliverables, 8).length) b.deliverables = "ใส่อย่างน้อย 1 ข้อ";
    if (referenceUrl && !/^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(referenceUrl)) b.referenceUrl = "ลิงก์นี้ใช้ไม่ได้ วางลิงก์คลิปทั้งลิงก์ หรือเว้นว่างไว้";
    if ((dealType === "paid" || dealType === "retainer") && max <= 0 && min <= 0) b.budget = "ใส่งบที่จ่ายได้ต่อครีเอเตอร์ 1 คน";
    else if (max > 0 && min > max) b.budget = "งบต่ำสุดมากกว่างบสูงสุด สลับตัวเลขให้ถูก";
    if (!f.due) b.due = "เลือกวันที่ต้องการให้ส่งงาน";
    else if (f.due < today) b.due = "วันส่งงานผ่านมาแล้ว เลือกวันใหม่";
    setBad(b);
    if (Object.values(b).some(Boolean)) {
      setErr("ยังลงประกาศไม่ได้ แก้ช่องที่มีข้อความสีแดงก่อน");
      focusFirstInvalid(root.current);
      return;
    }
    const smartBrief: StructuredBrief = {
      ...EMPTY_BRIEF,
      product: f.product.trim(),
      sellingPoints: lines(f.sellingPoints, 20),
      bannedClaims: lines(f.bannedClaims, 20),
      mustShow: f.mustShow.trim(),
      lengthSec: f.lengthSec,
    };
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ job: JobPost }>("/v1/market/jobs", {
        body: {
          brandName: f.brandName.trim(),
          title: f.title.trim(),
          body: f.body.trim(),
          category: f.category,
          platforms: f.platforms,
          budgetMin: min,
          budgetMax: max || min,
          followerMin: Number(f.followerMin) || 0,
          due: f.due,
          deliverables: lines(f.deliverables, 8, 120),
          dealType,
          ...(referenceUrl ? { referenceUrl } : {}),
          creatorsWanted: Math.min(50, Math.max(1, Number(f.creatorsWanted) || 1)),
          usageRights: f.usageRights.trim(),
          sendsProduct: f.sendsProduct,
          goal: f.goal,
          smartBrief,
          evergreen: f.evergreen,
          threeHooks: f.threeHooks,
          sparkAdsDays: f.sparkAdsDays,
          editableHandoff: f.editableHandoff,
          agreementText: f.agreementText.trim(),
        },
      });
      router.push(`/jobs/${r.job.id}`);
    } catch (er) {
      setErr((er as Error).message);
      setBusy(false);
    }
  };

  const most = mostToPay(f, feePct);
  return (
    <Page>
      <PageHead title="ลงประกาศงาน" sub="เล่างานครั้งเดียว ครีเอเตอร์ที่สนใจจะยื่นข้อเสนอพร้อมราคาเข้ามา ลงประกาศไม่มีค่าใช้จ่าย" />
      <form ref={root} onSubmit={submit} noValidate className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-6 md:gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <Group title="อยากได้งานแบบไหน">
            <Options label="แบบของงาน" value={f.goal} onChange={pickGoal} options={GOALS.map(([key, { label, sub }]) => ({ key, title: label, text: sub }))} />
          </Group>

          <Group title="สินค้า">
            {profile.loading && !profile.data ? (
              <div className="h-12 animate-pulse rounded-xl bg-n-100" aria-busy="true" aria-label="กำลังโหลดชื่อนายจ้าง" />
            ) : employer ? (
              <p className="flex flex-wrap items-center gap-x-3 text-base">
                <span>
                  ลงในชื่อ <b className="font-semibold">{employer.name}</b>
                </span>
                <Link href="/employer/profile" className="inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
                  แก้ไขข้อมูลนายจ้าง
                </Link>
              </p>
            ) : (
              <Field label="ชื่อร้านหรือแบรนด์" hint="ครีเอเตอร์เห็นชื่อนี้บนประกาศ ครั้งต่อไปจะใช้ชื่อเดียวกัน" error={bad.brandName}>
                <input value={f.brandName} onChange={(e) => set("brandName", e.target.value)} maxLength={60} autoComplete="organization" aria-invalid={!!bad.brandName} className={inputClass} />
              </Field>
            )}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label="ชื่อสินค้าหรือบริการ" error={bad.product}>
                <input value={f.product} onChange={(e) => set("product", e.target.value)} maxLength={120} aria-invalid={!!bad.product} placeholder="เช่น เซรั่มวิตามินซี 30 มล." className={inputClass} />
              </Field>
              <Field label="หมวดสินค้า">
                <Select value={f.category} onChange={(v) => set("category", v as MarketCategory)} options={PRODUCT_OPTIONS} />
              </Field>
            </div>
            <Field label="จุดขายที่อยากให้พูด" optional hint="บรรทัดละ 1 ข้อ เรียงจากสำคัญที่สุด">
              <textarea value={f.sellingPoints} onChange={(e) => set("sellingPoints", e.target.value)} rows={3} placeholder={"ซึมไว ไม่เหนียว\nผิวแพ้ง่ายใช้ได้"} className={areaClass} />
            </Field>
            <ComplianceHints text={`${f.product}\n${f.sellingPoints}`} />
            <div>
              <Button variant="sky" onClick={() => void writeDraft()} disabled={drafting || busy}>
                {drafting ? "กำลังเขียนประกาศ…" : "ให้ AI เขียนประกาศให้"}
              </Button>
              <p className="mt-1.5 text-sm text-ink-2">เขียนหัวข้อ รายละเอียด และสิ่งที่ต้องส่งจากข้อมูลด้านบน ใช้เครดิตตามจริง แก้ก่อนลงประกาศได้ทุกช่อง</p>
              <AiProblem error={aiErr} className="mt-2" />
              {draft && (
                <div role="status" className="mt-3 rounded-2xl bg-sky-tint px-4 py-3 text-sm">
                  <p className="font-medium">เขียนให้แล้ว อ่านและแก้ด้านล่างก่อนลงประกาศ</p>
                  {draft.complianceWarnings.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                      {draft.complianceWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                  {before && (
                    <button
                      type="button"
                      onClick={() => {
                        setF(before);
                        setBefore(null);
                        setDraft(null);
                      }}
                      className="mt-1 min-h-11 font-medium text-sky-ink underline underline-offset-4"
                    >
                      เอาที่ฉันเขียนไว้กลับมา
                    </button>
                  )}
                </div>
              )}
            </div>
          </Group>

          <Group title="ประกาศ">
            <Field label="หัวข้องาน" error={bad.title} count={`${f.title.length}/100`}>
              <input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={100} aria-invalid={!!bad.title} placeholder="เช่น หาครีเอเตอร์รีวิวเซรั่มวิตามินซี สายผิวแพ้ง่าย" className={inputClass} />
            </Field>
            <Field label="รายละเอียด" error={bad.body} count={`${f.body.length}/1500`}>
              <textarea value={f.body} onChange={(e) => set("body", e.target.value.slice(0, 1500))} rows={6} aria-invalid={!!bad.body} placeholder="อยากให้ใครดู อยากได้คลิปแนวไหน โทนแบบไหน" className={areaClass} />
            </Field>
            <ComplianceHints text={`${f.title}\n${f.body}`} />
            <Field label="สิ่งที่ต้องส่ง" hint="บรรทัดละ 1 ข้อ ไม่เกิน 8 ข้อ ใช้เป็นข้อตกลงและรายการตรวจตอนส่งร่าง" error={bad.deliverables}>
              <textarea value={f.deliverables} onChange={(e) => set("deliverables", e.target.value)} rows={3} aria-invalid={!!bad.deliverables} className={areaClass} />
            </Field>
            <div>
              <p className="text-sm font-medium">{f.goal === "ugc_ads" ? "จะเอาคลิปไปใช้ที่ไหน" : "ให้ลงช่องทางไหน"}</p>
              <div className="mt-1.5">
                <Chips
                  options={PLATFORM_OPTIONS}
                  value={f.platforms}
                  onChange={(v) => set("platforms", v)}
                  max={4}
                  label="ช่องทาง"
                  render={(p, text) => (
                    <>
                      <PlatformIcon p={p} size={14} decor /> {text}
                    </>
                  )}
                />
              </div>
              {bad.platforms && (
                <p role="alert" className="mt-1 text-sm text-bad">
                  {bad.platforms}
                </p>
              )}
            </div>
            <Field label="ลิงก์คลิปตัวอย่าง" optional hint="คลิปแนวที่อยากได้ ช่วยให้เข้าใจตรงกันเร็วขึ้น" error={bad.referenceUrl}>
              <input value={f.referenceUrl} onChange={(e) => set("referenceUrl", e.target.value)} maxLength={300} inputMode="url" aria-invalid={!!bad.referenceUrl} placeholder="วางลิงก์จาก TikTok, Instagram หรือ YouTube" className={inputClass} />
            </Field>
          </Group>

          <Group title="กติกาของคลิป" sub="ครีเอเตอร์จะเห็นเป็นรายการเช็กก่อนส่งร่าง ยิ่งชัดยิ่งแก้น้อยรอบ">
            <Field label="คำหรือคำอ้างที่ห้ามพูด" optional hint="บรรทัดละ 1 ข้อ">
              <textarea value={f.bannedClaims} onChange={(e) => set("bannedClaims", e.target.value)} rows={3} placeholder={"ห้ามบอกว่ารักษาสิว\nห้ามเทียบกับแบรนด์อื่น"} className={areaClass} />
            </Field>
            <Field label="สิ่งที่ต้องเห็นในคลิป" optional>
              <input value={f.mustShow} onChange={(e) => set("mustShow", e.target.value)} maxLength={300} placeholder="เช่น ฉลากหน้าขวด และตอนทาจริง" className={inputClass} />
            </Field>
            <div>
              <p className="text-sm font-medium">ความยาวคลิป</p>
              <div className="mt-1.5">
                <Chips options={LENGTHS} value={[String(f.lengthSec) as (typeof LENGTHS)[number][0]]} onChange={(v) => set("lengthSec", Number(v[0] ?? 0))} single label="ความยาวคลิป" />
              </div>
            </div>
            <Switch checked={f.threeHooks} onChange={(v) => set("threeHooks", v)} label={THREE_HOOKS_LABEL} sub={THREE_HOOKS_SUB} />
            <Switch checked={f.evergreen} onChange={(v) => set("evergreen", v)} label={EVERGREEN_LABEL} sub={EVERGREEN_SUB} />
          </Group>

          <Group title="สิทธิ์ใช้คลิป">
            <AdRightsPicker value={f.sparkAdsDays} onChange={(v) => set("sparkAdsDays", v)} hint={f.goal === "ugc_ads" && f.sparkAdsDays === 0 ? "งานนี้เป็นคลิปไว้ยิงแอด เลือกระยะเวลาไว้ด้วย" : "ครีเอเตอร์จะคิดราคารวมสิทธิ์นี้"} />
            <Field label="ใช้ที่อื่นด้วยไหม" optional>
              <input value={f.usageRights} onChange={(e) => set("usageRights", e.target.value)} maxLength={120} placeholder="เช่น ลงเพจร้านและหน้าสินค้า" className={inputClass} />
            </Field>
            <Switch
              checked={f.editableHandoff}
              onChange={(v) => set("editableHandoff", v)}
              label={`ขอไฟล์โปรเจกต์ด้วย +${baht(FEES.editableHandoffThb)} ต่อคน`}
              sub="เปิดใน Edity แล้วแก้ข้อความ ราคา หรือช่วงเปิดคลิปเองได้ โดยไม่ต้องถ่ายใหม่"
            />
          </Group>

          <Group title="งบและกำหนดส่ง">
            {(f.goal === "organic" || f.goal === "ugc_ads") && (
              <Chips
                options={[
                  ["once", "จ่ายต่อคลิป"],
                  ["month", DEAL_TYPES.retainer],
                ]}
                value={[f.retainer ? "month" : "once"]}
                onChange={(v) => set("retainer", v[0] === "month")}
                single
                label="วิธีจ่าย"
              />
            )}
            <div data-invalid={bad.budget ? "" : undefined}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="งบต่ำสุด">
                  <NumberInput value={f.budgetMin} onChange={(v) => set("budgetMin", v)} suffix="บาท" placeholder="0" aria-invalid={!!bad.budget} />
                </Field>
                <Field label="งบสูงสุด">
                  <NumberInput value={f.budgetMax} onChange={(v) => set("budgetMax", v)} suffix="บาท" placeholder="0" aria-invalid={!!bad.budget} />
                </Field>
              </div>
              <p role={bad.budget ? "alert" : undefined} className={cn("mt-1.5 text-sm", bad.budget ? "text-bad" : "text-ink-2")}>
                {bad.budget ?? BUDGET_HINT[dealType]}
              </p>
              <BudgetCoach f={f} draft={draft} feePct={feePct} onUse={(min, max) => setF((x) => ({ ...x, budgetMin: String(min), budgetMax: String(max) }))} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="รับกี่คน">
                <NumberInput value={f.creatorsWanted} onChange={(v) => set("creatorsWanted", String(Math.min(50, Number(v) || 0) || ""))} suffix="คน" placeholder="1" />
              </Field>
              <Field label="ผู้ติดตามขั้นต่ำ" optional>
                <NumberInput value={f.followerMin} onChange={(v) => set("followerMin", v)} placeholder="ไม่กำหนด" />
              </Field>
              <Field label="ส่งงานภายใน" error={bad.due}>
                <input type="date" value={f.due} min={today} onChange={(e) => set("due", e.target.value)} aria-invalid={!!bad.due} className={cn(inputClass, "tnum")} />
              </Field>
            </div>
            <Switch
              checked={!!f.due && f.due <= rushDay}
              onChange={(v) => set("due", v ? rushDay : dayFromNow(14))}
              label="งานด่วน ส่งภายใน 48 ชั่วโมง"
              sub="ประกาศจะติดป้ายงานด่วน ครีเอเตอร์อาจเสนอราคาสูงกว่าปกติ"
            />
            <Switch
              checked={f.sendsProduct}
              onChange={(v) => set("sendsProduct", v)}
              label="ส่งสินค้าให้ครีเอเตอร์"
              sub={dealType === "barter" ? "งานแลกสินค้าต้องส่งสินค้าให้เสมอ" : "เปิดแล้วกำหนดส่งจะเริ่มนับตอนครีเอเตอร์ได้รับของ"}
              disabled={dealType === "barter"}
            />
            <Field label="ข้อตกลงเพิ่มเติม" optional hint="Edity ใส่ข้อตกลงมาตรฐาน 5 ข้อให้แล้ว: สิ่งที่ส่ง กำหนดส่ง รอบแก้ สิทธิ์ยิงแอด และการจ่ายเงิน" count={`${f.agreementText.length}/3000`}>
              <textarea value={f.agreementText} onChange={(e) => set("agreementText", e.target.value.slice(0, 3000))} rows={3} placeholder="เช่น ห้ามรับงานแบรนด์คู่แข่งใน 30 วัน" className={areaClass} />
            </Field>
            {draft?.agreementText && !f.agreementText && (
              <details className="text-sm">
                <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sky-deep">ดูข้อตกลงที่ AI ร่างไว้</summary>
                <p className="mt-1 whitespace-pre-line rounded-2xl bg-n-100 px-4 py-3">{draft.agreementText}</p>
                <Button variant="line" size="sm" className="mt-2" onClick={() => set("agreementText", draft.agreementText.slice(0, 3000))}>
                  ใช้ข้อความนี้
                </Button>
              </details>
            )}
          </Group>
        </div>

        {/* what will go up, read back while the form is filled in; on a phone it closes the form */}
        <Card as="aside" tone="sky" aria-labelledby="job-sum-h" className="lg:sticky lg:top-28 low:static">
          <h2 id="job-sum-h" className={cn("line-clamp-3 text-xl font-semibold", !f.title.trim() && "text-ink-2")}>
            {f.title.trim() || "ประกาศของคุณ"}
          </h2>
          <dl className="mt-3 divide-y divide-line">
            <Pair name="งานแบบ">{JOB_GOAL[f.goal].label}</Pair>
            <Pair name="งบต่อคน">{budgetText(f)}</Pair>
            <Pair name="รับกี่คน">{Math.max(1, Number(f.creatorsWanted) || 1)} คน</Pair>
            {f.due && <Pair name="ส่งงานภายใน">{thDate(f.due)}</Pair>}
            {most.total > 0 && (
              <Pair name="จ่ายสูงสุดรวม" strong>
                <span className="text-2xl">{baht(most.total)}</span>
              </Pair>
            )}
          </dl>
          <p className="mt-2 text-sm text-n-700">ลงประกาศฟรี มีค่าบริการ {feePct}% ตอนคุณรับข้อเสนอและชำระเงินเท่านั้น</p>
          <Problem className="mt-3">{err}</Problem>
          <Button type="submit" size="lg" disabled={busy} className="mt-4 w-full">
            {busy ? "กำลังลงประกาศ…" : "ลงประกาศ"}
          </Button>
          <ButtonLink href="/employer/jobs" variant="quiet" className="mt-1 w-full">
            ยกเลิก
          </ButtonLink>
        </Card>
      </form>
    </Page>
  );
}

const budgetText = (f: Form) => {
  const min = Number(f.budgetMin) || 0;
  const max = Number(f.budgetMax) || min;
  if (!max) return "ยังไม่ได้ใส่";
  return min > 0 && min < max ? `${baht(min)} ถึง ${baht(max)}` : baht(max);
};

/** the most this post can cost, fee included */
function mostToPay(f: Form, feePct: number) {
  const max = Number(f.budgetMax) || Number(f.budgetMin) || 0;
  const people = Math.max(1, Number(f.creatorsWanted) || 1);
  const each = max + (f.editableHandoff ? FEES.editableHandoffThb : 0);
  return { max, people, total: max > 0 ? people * (each + Math.round((each * feePct) / 100)) : 0 };
}

/** what the numbers add up to, and the range the AI suggested for this brief */
function BudgetCoach({ f, draft, feePct, onUse }: { f: Form; draft: SmartBriefDraft | null; feePct: number; onUse: (min: number, max: number) => void }) {
  const { max, people, total } = mostToPay(f, feePct);
  const lo = draft?.recommendedBudgetMin ?? 0;
  const hi = draft?.recommendedBudgetMax ?? 0;
  const asks = [f.sparkAdsDays > 0 && "สิทธิ์ยิงแอด", f.threeHooks && "ช่วงเปิด 3 แบบ", f.editableHandoff && "ไฟล์โปรเจกต์"].filter(Boolean).join(" และ ");
  if (!max && !hi) return null;
  return (
    <div className="mt-3 rounded-2xl bg-n-100 px-4 py-3 text-sm">
      {max > 0 && (
        <p>
          จ่ายสูงสุดรวม <b className="tnum font-semibold">{baht(total)}</b>
          <span className="text-ink-2">
            {" "}
            สำหรับ {people} คน รวมค่าบริการ {feePct}%{f.editableHandoff ? " และไฟล์โปรเจกต์" : ""}
          </span>
        </p>
      )}
      {hi > 0 && lo <= hi && (
        <p className="mt-1">
          AI แนะนำงบต่อคน{" "}
          <b className="tnum font-semibold">
            {baht(lo)} ถึง {baht(hi)}
          </b>{" "}
          <button type="button" onClick={() => onUse(lo, hi)} className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
            ใช้ช่วงนี้
          </button>
        </p>
      )}
      {max > 0 && asks && <p className="mt-1 text-ink-2">งานนี้ขอ{asks}ด้วย ครีเอเตอร์จะคิดราคารวมส่วนนี้</p>}
    </div>
  );
}
