"use client";

/**
 * /employer/jobs/new: a job, written the way people write a post. The words and the pictures come first;
 * what it pays and the rest are chips that open one at a time, and what most posts leave as it is waits
 * under "ตั้งค่าเพิ่ม". The same post is drawn beside it as creators will see it.
 *
 * What is typed here is also the structured brief that the creator's checklist, the brand's own review and
 * the AI that cuts the clip read later.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CampaignGoal, DealType, EmployerPlanId, EmployerPlanInfo, EmployerProfile, JobPost, JobTextDraft, MarketCategory, Platform, SmartBriefDraft } from "@/lib/api/types";
import { DEAL_TYPES, FEES, PLATFORMS } from "@/lib/api/types";
import { PRODUCT_OPTIONS } from "@/components/employer/controls";
import { EMPTY_BRIEF, type StructuredBrief } from "@/lib/market/brief";
import { JOB_GOAL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, Pair } from "@/components/ui/Card";
import { chipClass, Options } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { Face, Verified } from "@/components/market/Cover";
import { Select } from "@/components/market/HireBrowse";
import { JobPostCard } from "@/components/market/JobPostCard";
import { Chips, Empty, Field, NumberInput, Switch, areaClass, focusFirstInvalid, inputClass, Stepper } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { AdRightsPicker, AiProblem, ComplianceHints, EVERGREEN_LABEL, EVERGREEN_SUB, RUSH_DAYS, THREE_HOOKS_LABEL, THREE_HOOKS_SUB } from "./shared";
import { Skeleton } from "@/components/ui/Skeleton";
import { OldPost } from "./OldPost";
import { AddPictures, PictureRow, sending, usePictureSend, type PostPicture } from "./PostPictures";
import { badSite, tooShort, useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";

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
/** said until the last red field is right */
const BLOCKED = "ยังลงประกาศไม่ได้ แก้ช่องที่มีข้อความสีแดงก่อน";

/** the chips under the words, in the order they stand */
type Part = "product" | "goal" | "budget" | "people" | "due" | "platforms" | "followers";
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
  creatorsWanted: 1,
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
  const [pasting, setPasting] = useState(false);
  /** what the AI left for the person to fill in after reading an old post */
  const [read, setRead] = useState(false);
  const [pictures, setPictures] = useState<PostPicture[]>([]);
  const picture = usePictureSend(userId, setPictures);
  const [part, setPart] = useState<Part | null>("product");
  const [more, setMore] = useState(false);
  const panel = useId();
  const send = useSubmit();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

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
  };

  const min = Number(f.budgetMin) || 0;
  const max = Number(f.budgetMax) || 0;
  const c = useChecks<JobField>({
    brandName: !employer && f.brandName.trim().length < 2 && "ใส่ชื่อร้านหรือแบรนด์ อย่างน้อย 2 ตัวอักษร",
    product: f.product.trim().length < 2 && "ใส่ชื่อสินค้าหรือบริการ",
    title: tooShort(f.title, 8),
    body: tooShort(f.body, 20),
    platforms: !f.platforms.length && "เลือกอย่างน้อย 1 ช่องทาง",
    deliverables: !lines(f.deliverables, 8).length && "ใส่อย่างน้อย 1 ข้อ",
    referenceUrl: badSite(f.referenceUrl) && "ลิงก์นี้ใช้ไม่ได้ วางลิงก์คลิปทั้งลิงก์ หรือเว้นว่างไว้",
    budget:
      max > 0 && min > max
        ? "งบต่ำสุดมากกว่างบสูงสุด สลับตัวเลขให้ถูก"
        : (dealType === "paid" || dealType === "retainer") && max <= 0 && min <= 0 && "ใส่งบที่จ่ายได้ต่อครีเอเตอร์ 1 คน",
    due: !f.due ? "เลือกวันที่ต้องการให้ส่งงาน" : f.due < today && "วันส่งงานผ่านมาแล้ว เลือกวันใหม่",
  });

  const writeDraft = async () => {
    if (f.product.trim().length < 2) {
      c.show(["product"]);
      setPart("product");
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
      setRead(false);
      setDraft(r.draft);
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

  const fillFrom = (d: JobTextDraft) => {
    setPasting(false);
    setBefore(f);
    setDraft(null);
    setRead(true);
    setF((x) => ({
      ...x,
      title: d.title || x.title,
      body: d.body || x.body,
      category: d.category ?? x.category,
      platforms: d.platforms.length ? d.platforms : x.platforms,
      deliverables: d.deliverables.join("\n") || x.deliverables,
      budgetMin: d.budgetMin ? String(d.budgetMin) : x.budgetMin,
      budgetMax: d.budgetMax ? String(d.budgetMax) : x.budgetMax,
      creatorsWanted: d.creatorsWanted ?? x.creatorsWanted,
      followerMin: d.followerMin ? String(d.followerMin) : x.followerMin,
      due: d.due && d.due >= today ? d.due : x.due,
      goal: d.dealType === "affiliate" ? "affiliate" : d.dealType === "barter" ? "barter" : x.goal,
      retainer: d.dealType === "retainer",
      sendsProduct: d.dealType === "barter" || (d.sendsProduct ?? x.sendsProduct),
    }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    let referenceUrl = f.referenceUrl.trim();
    if (referenceUrl && !/^https?:\/\//i.test(referenceUrl)) referenceUrl = `https://${referenceUrl}`;
    c.showAll();
    if (!c.ok) {
      const shut = (["product", "budget", "due", "platforms"] as const).find((k) => c.wrong(k));
      if (shut) setPart(shut);
      if (c.wrong("deliverables") || c.wrong("referenceUrl")) setMore(true);
      send.setError(BLOCKED);
      return focusFirstInvalid(root.current);
    }
    if (sending(pictures)) return send.setError("รูปยังอัปโหลดไม่เสร็จ รอสักครู่แล้วกดอีกครั้ง");
    if (pictures.some((p) => p.error)) return send.setError("มีรูปที่อัปโหลดไม่สำเร็จ กดลองใหม่หรือเอารูปนั้นออก");
    const smartBrief: StructuredBrief = {
      ...EMPTY_BRIEF,
      product: f.product.trim(),
      sellingPoints: lines(f.sellingPoints, 20),
      bannedClaims: lines(f.bannedClaims, 20),
      mustShow: f.mustShow.trim(),
      lengthSec: f.lengthSec,
    };
    await send.run(async () => {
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
          creatorsWanted: f.creatorsWanted,
          usageRights: f.usageRights.trim(),
          sendsProduct: f.sendsProduct,
          goal: f.goal,
          smartBrief,
          evergreen: f.evergreen,
          threeHooks: f.threeHooks,
          sparkAdsDays: f.sparkAdsDays,
          editableHandoff: f.editableHandoff,
          agreementText: f.agreementText.trim(),
          images: pictures.flatMap((p) => p.url ?? []),
        },
      });
      router.push(`/jobs/${r.job.id}`);
    }, "leave");
  };

  const most = mostToPay(f, feePct);
  const name = employer?.name ?? f.brandName.trim();
  const post: JobPost = {
    id: "preview",
    ownerId: userId ?? "",
    brandName: name || "ชื่อร้านหรือแบรนด์",
    ...(employer ? { employer } : {}),
    title: f.title.trim() || "หัวข้อประกาศ",
    body: f.body.trim() || "รายละเอียดที่คุณเขียนจะขึ้นตรงนี้",
    images: pictures.map((p) => p.local),
    category: f.category,
    platforms: f.platforms,
    budgetMin: min,
    budgetMax: max || min,
    deliverables: [],
    followerMin: Number(f.followerMin) || 0,
    due: f.due || today,
    status: "open",
    proposalCount: 0,
    createdAt: `${today}T05:00:00.000Z`,
    dealType,
    creatorsWanted: f.creatorsWanted,
    usageRights: f.usageRights,
    sendsProduct: f.sendsProduct,
    goal: f.goal,
    sparkAdsDays: f.sparkAdsDays,
  };

  const chips: { key: Part; name: string; value: string; bad?: boolean }[] = [
    { key: "product", name: "สินค้า", value: f.product.trim() || "ยังไม่ได้ใส่", bad: !!c.error("product") },
    { key: "goal", name: "งาน", value: JOB_GOAL[f.goal].label },
    { key: "budget", name: "งบ", value: budgetText(f), bad: !!c.error("budget") },
    { key: "people", name: "รับ", value: `${f.creatorsWanted} คน` },
    { key: "due", name: "ส่งงาน", value: f.due ? thDate(f.due) : "ยังไม่ได้เลือก", bad: !!c.error("due") },
    { key: "platforms", name: "ลงที่", value: f.platforms.map((p) => PLATFORMS[p]).join(", ") || "ยังไม่ได้เลือก", bad: !!c.error("platforms") },
    { key: "followers", name: "ผู้ติดตาม", value: Number(f.followerMin) > 0 ? `${count(Number(f.followerMin))} ขึ้นไป` : "ไม่กำหนด" },
  ];

  const parts: Record<Part, ReactNode> = {
    product: (
      <>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="ชื่อสินค้าหรือบริการ" {...c.field("product")}>
            <input {...c.input("product")} value={f.product} onChange={(e) => set("product", e.target.value)} maxLength={120} placeholder="เช่น เซรั่มวิตามินซี 30 มล." className={inputClass} />
          </Field>
          <Field label="หมวดสินค้า">
            <Select value={f.category} onChange={(v) => set("category", v as MarketCategory)} options={PRODUCT_OPTIONS} />
          </Field>
        </div>
        <Field label="จุดขายที่อยากให้พูด" optional hint="บรรทัดละ 1 ข้อ เรียงจากสำคัญที่สุด">
          <textarea value={f.sellingPoints} onChange={(e) => set("sellingPoints", e.target.value)} rows={3} placeholder={"ซึมไว ไม่เหนียว\nผิวแพ้ง่ายใช้ได้"} className={areaClass} />
        </Field>
        <ComplianceHints text={`${f.product}\n${f.sellingPoints}`} />
        <Switch
          checked={f.sendsProduct}
          onChange={(v) => set("sendsProduct", v)}
          label="ส่งสินค้าให้ครีเอเตอร์"
          sub={dealType === "barter" ? "งานแลกสินค้าต้องส่งสินค้าให้เสมอ" : "เปิดแล้วกำหนดส่งจะเริ่มนับตอนครีเอเตอร์ได้รับของ"}
          disabled={dealType === "barter"}
        />
      </>
    ),
    goal: <Options label="แบบของงาน" value={f.goal} onChange={pickGoal} options={GOALS.map(([key, { label, sub }]) => ({ key, title: label, text: sub }))} />,
    budget: (
      <>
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
        <div data-invalid={c.error("budget") ? "" : undefined}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="งบต่ำสุด">
              <NumberInput {...c.input("budget")} value={f.budgetMin} onChange={(v) => set("budgetMin", v)} suffix="บาท" placeholder="0" />
            </Field>
            <Field label="งบสูงสุด">
              <NumberInput {...c.input("budget")} value={f.budgetMax} onChange={(v) => set("budgetMax", v)} suffix="บาท" placeholder="0" />
            </Field>
          </div>
          <p id={c.field("budget").errorId} role={c.error("budget") ? "alert" : undefined} className={cn("mt-1.5 text-sm", c.error("budget") ? "text-bad" : "text-ink-2")}>
            {c.error("budget") ?? BUDGET_HINT[dealType]}
          </p>
          <BudgetCoach f={f} draft={draft} feePct={feePct} onUse={(min, max) => setF((x) => ({ ...x, budgetMin: String(min), budgetMax: String(max) }))} />
        </div>
      </>
    ),
    people: (
      <Field group label="รับกี่คน" className="max-w-56">
        <Stepper label="จำนวนคน" unit="คน" min={1} max={50} value={f.creatorsWanted} onChange={(v) => set("creatorsWanted", v)} />
      </Field>
    ),
    due: (
      <>
        <Field label="ส่งงานภายใน" className="max-w-56" {...c.field("due")}>
          <input {...c.input("due")} type="date" value={f.due} min={today} onChange={(e) => set("due", e.target.value)} className={cn(inputClass, "tnum")} />
        </Field>
        <Switch
          checked={!!f.due && f.due <= rushDay}
          onChange={(v) => set("due", v ? rushDay : dayFromNow(14))}
          label="งานด่วน ส่งภายใน 48 ชั่วโมง"
          sub="ประกาศจะติดป้ายงานด่วน ครีเอเตอร์อาจเสนอราคาสูงกว่าปกติ"
        />
      </>
    ),
    platforms: (
      <div data-invalid={c.error("platforms") ? "" : undefined}>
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
        {c.error("platforms") && (
          <p role="alert" className="mt-1 text-sm text-bad">
            {c.error("platforms")}
          </p>
        )}
      </div>
    ),
    followers: (
      <Field label="ผู้ติดตามขั้นต่ำ" optional className="max-w-56" hint="เว้นว่างไว้ถ้ารับทุกขนาดช่อง">
        <NumberInput value={f.followerMin} onChange={(v) => set("followerMin", v)} suffix="คน" placeholder="ไม่กำหนด" />
      </Field>
    ),
  };

  const deliver = lines(f.deliverables, 8).length;
  return (
    <Page>
      <PageHead title="ลงประกาศงาน" sub="เล่างานครั้งเดียว ครีเอเตอร์ที่สนใจจะยื่นข้อเสนอพร้อมราคาเข้ามา ลงประกาศไม่มีค่าใช้จ่าย" />
      <form ref={root} onSubmit={submit} noValidate className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-6 md:gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
          <Card as="section" aria-label="โพสต์">
            {profile.loading && !profile.data ? (
              <Skeleton className="h-11 rounded-xl" aria-busy="true" aria-label="กำลังโหลดชื่อนายจ้าง" />
            ) : employer ? (
              <div className="flex items-center gap-3">
                <Face name={employer.name} image={employer.logo} size={44} />
                <p className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">
                  <span className="truncate">{employer.name}</span>
                  {employer.verified && <Verified />}
                </p>
                <Link href="/employer/profile" className="inline-flex min-h-11 shrink-0 items-center text-sm text-sky-deep hover:text-ink hover:underline">
                  แก้ไขข้อมูล
                </Link>
              </div>
            ) : (
              <Field label="ชื่อร้านหรือแบรนด์" hint="ครีเอเตอร์เห็นชื่อนี้บนประกาศ ครั้งต่อไปจะใช้ชื่อเดียวกัน" {...c.field("brandName")}>
                <input {...c.input("brandName")} value={f.brandName} onChange={(e) => set("brandName", e.target.value)} maxLength={60} autoComplete="organization" className={inputClass} />
              </Field>
            )}
            <div className="mt-4 grid gap-4">
              <Field label="หัวข้อ" {...c.field("title")} count={`${f.title.length}/100`}>
                <input {...c.input("title")} value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={100} placeholder="เช่น หาครีเอเตอร์รีวิวเซรั่มวิตามินซี สายผิวแพ้ง่าย" className={cn(inputClass, "font-semibold placeholder:font-normal")} />
              </Field>
              <Field label="เล่างานให้ครีเอเตอร์ฟัง" {...c.field("body")} count={`${f.body.length}/1500`}>
                <textarea
                  {...c.input("body")}
                  value={f.body}
                  onChange={(e) => set("body", e.target.value.slice(0, 1500))}
                  rows={8}
                  placeholder={"กำลังหาครีเอเตอร์แบบไหน อยากให้ใครดู\nอยากได้คลิปแนวไหน โทนแบบไหน\nมีอะไรที่ต้องรู้ก่อนรับงาน"}
                  className={cn(areaClass, "[field-sizing:content] min-h-52")}
                />
              </Field>
              <ComplianceHints text={`${f.title}\n${f.body}`} />
              <PictureRow value={pictures} onDrop={picture.drop} onAgain={picture.again} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <AddPictures count={pictures.length} onFiles={picture.add} />
              <Button variant="sky" size="sm" onClick={() => void writeDraft()} busy={drafting} disabled={send.busy}>
                ให้ AI เขียนให้
              </Button>
              <Button variant="quiet" size="sm" onClick={() => setPasting(true)} disabled={drafting || send.busy}>
                วางโพสต์เดิม
              </Button>
            </div>
            <p className="mt-1.5 text-sm text-ink-2">AI เขียนจากสินค้าและจุดขายด้านล่าง ใช้เครดิตตามจริง แก้ได้ทุกช่อง</p>
            <AiProblem error={aiErr} className="mt-2" />
            {(draft || read) && (
              <div role="status" className="mt-3 rounded-2xl bg-sky-tint px-4 py-3 text-sm">
                <p className="font-medium">{read ? "แยกลงช่องให้แล้ว ตรวจและเติมช่องที่โพสต์เดิมไม่ได้บอก" : "เขียนให้แล้ว อ่านและแก้ก่อนลงประกาศ"}</p>
                {draft && draft.complianceWarnings.length > 0 && (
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
                      setRead(false);
                    }}
                    className="mt-1 min-h-11 font-medium text-sky-ink underline underline-offset-4"
                  >
                    เอาที่ฉันเขียนไว้กลับมา
                  </button>
                )}
              </div>
            )}
          </Card>

          <Card as="section" aria-labelledby="job-facts-h">
            <h2 id="job-facts-h" className="text-xl font-semibold">
              ข้อมูลที่ขึ้นใต้โพสต์
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {chips.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  aria-expanded={part === x.key}
                  aria-controls={panel}
                  onClick={() => setPart(part === x.key ? null : x.key)}
                  className={chipClass(false, cn("max-w-full", part === x.key && "!bg-white !text-ink !shadow-[inset_0_0_0_1.5px_var(--ink)]", x.bad && "!text-bad !shadow-[inset_0_0_0_1.5px_var(--bad)]"))}
                >
                  <span className={cn(!x.bad && "text-ink-2")}>{x.name}</span>
                  <span className="tnum min-w-0 truncate font-medium">{x.value}</span>
                  <ChevronDown size={15} aria-hidden className={cn("shrink-0 transition-transform", part === x.key && "rotate-180")} />
                </button>
              ))}
            </div>
            <div id={panel} className="mt-5 grid gap-5 border-t border-line-2 pt-5 empty:hidden">
              {part && parts[part]}
            </div>
          </Card>

          <Card as="section">
            <details open={more} onToggle={(e) => setMore(e.currentTarget.open)} >
              <summary className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-xl font-semibold">ตั้งค่าเพิ่ม</span>
                  <span className="block text-sm text-ink-2">
                    {`ต้องส่ง ${deliver} อย่าง, ${f.sparkAdsDays ? `ยิงแอดได้ ${f.sparkAdsDays} วัน` : "ไม่รวมสิทธิ์ยิงแอด"}, ${f.agreementText.trim() ? "มีข้อตกลงเพิ่ม" : "ใช้ข้อตกลงมาตรฐาน"}`}
                  </span>
                </span>
              </summary>
              <div className="mt-5 grid gap-5">
                <Field label="สิ่งที่ต้องส่ง" hint="บรรทัดละ 1 ข้อ ไม่เกิน 8 ข้อ ใช้เป็นข้อตกลงและรายการตรวจตอนส่งร่าง" {...c.field("deliverables")}>
                  <textarea {...c.input("deliverables")} value={f.deliverables} onChange={(e) => set("deliverables", e.target.value)} rows={3} className={areaClass} />
                </Field>
                <Field label="ลิงก์คลิปตัวอย่าง" optional hint="คลิปแนวที่อยากได้ ช่วยให้เข้าใจตรงกันเร็วขึ้น" {...c.field("referenceUrl")}>
                  <input {...c.input("referenceUrl")} value={f.referenceUrl} onChange={(e) => set("referenceUrl", e.target.value)} maxLength={300} inputMode="url" placeholder="วางลิงก์จาก TikTok, Instagram หรือ YouTube" className={inputClass} />
                </Field>
              </div>

              <More title="กติกาของคลิป" sub="ครีเอเตอร์จะเห็นเป็นรายการเช็กก่อนส่งร่าง ยิ่งชัดยิ่งแก้น้อยรอบ">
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
              </More>

              <More title="สิทธิ์ใช้คลิป">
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
              </More>

              <More title="ข้อตกลง">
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
              </More>
            </details>
          </Card>
        </div>

        {/* beside the form on a wide screen: the button first, so it never leaves the window. On a phone the post is read first, then sent */}
        <aside className="flex min-w-0 flex-col gap-4 md:gap-5 lg:sticky lg:top-28 lg:flex-col-reverse low:static">
          <section aria-labelledby="job-look-h">
            <h2 id="job-look-h" className="mb-2 text-base font-semibold">
              โพสต์จะออกมาแบบนี้
            </h2>
            <JobPostCard job={post} preview />
          </section>
          <Card as="div" tone="sky">
            {most.total > 0 && (
              <dl>
                <Pair name="จ่ายสูงสุดรวม" strong>
                  <span className="text-2xl">{baht(most.total)}</span>
                </Pair>
              </dl>
            )}
            <p className="text-sm text-n-700">ลงประกาศฟรี มีค่าบริการ {feePct}% ตอนคุณรับข้อเสนอและชำระเงินเท่านั้น</p>
            <Problem className="mt-3">{send.error === BLOCKED && c.ok ? null : send.error}</Problem>
            <Button type="submit" size="lg" {...send.button} className="mt-4 w-full">
              ลงประกาศ
            </Button>
            <ButtonLink href="/employer/jobs" variant="quiet" className="mt-1 w-full">
              ยกเลิก
            </ButtonLink>
          </Card>
        </aside>
      </form>
      {pasting && <OldPost onRead={fillFrom} onClose={() => setPasting(false)} />}
    </Page>
  );
}

/** one subject inside "ตั้งค่าเพิ่ม" */
const More = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="mt-6 border-t border-line-2 pt-5">
    <h3 className="text-lg font-semibold">{title}</h3>
    {sub && <p className="mt-0.5 max-w-[62ch] text-sm text-ink-2">{sub}</p>}
    <div className="mt-4 grid gap-5">{children}</div>
  </section>
);

const budgetText = (f: Form) => {
  const min = Number(f.budgetMin) || 0;
  const max = Number(f.budgetMax) || min;
  if (!max) return "ยังไม่ได้ใส่";
  return min > 0 && min < max ? `${baht(min)} ถึง ${baht(max)}` : baht(max);
};

/** the most this post can cost, fee included */
function mostToPay(f: Form, feePct: number) {
  const max = Number(f.budgetMax) || Number(f.budgetMin) || 0;
  const people = f.creatorsWanted;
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
