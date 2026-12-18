"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { api, outOfCredits } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import {
  AGE_GROUPS,
  CONTENT_STYLES,
  DEAL_TYPES,
  MARKET_CATEGORIES,
  PLATFORMS,
  PROFILE_MIN,
  type AgeGroup,
  type ContentStyle,
  type CreatorProfile,
  type DealType,
  type HubProfile,
  type MarketCategory,
  type Platform,
  type User,
} from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { AVAILABILITY, PROFILE_FIELD } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SaveBar } from "@/components/ui/SaveBar";
import { Mark } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { areaClass, Chips, Field, Group, inputClass, NumberInput, PicturePicker, SaveNote, focusFirstInvalid } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { askCoach, RATES_NOTE, type Coach, type Rates } from "./finance/rates";
import { Offer } from "./Offer";
import { Skeleton } from "@/components/ui/Skeleton";
import { useHandleCheck } from "@/lib/hub/handle-check";
import { badEmail, badLink, badPhone, tooShort, useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";

type Row = { platform: Platform; followers: string; avgViews: string; url: string };
type Form = {
  name: string;
  handle: string;
  avatar: string;
  tagline: string;
  bio: string;
  city: string;
  categories: MarketCategory[];
  styles: ContentStyle[];
  platforms: Row[];
  femalePct: string;
  ages: AgeGroup[];
  audienceNote: string;
  dealTypes: DealType[];
  rateFrom: string;
  availability: CreatorProfile["availability"];
  line: string;
  phone: string;
  email: string;
};

const entries = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];

function toForm(p: HubProfile, fallbackName: string, fallbackAvatar: string): Form {
  const c = p.creator;
  return {
    name: c?.name ?? fallbackName,
    handle: c?.handle ?? "",
    avatar: c?.avatar ?? fallbackAvatar,
    tagline: c?.tagline ?? "",
    bio: c?.bio ?? "",
    city: c?.city ?? "",
    categories: c?.categories ?? [],
    styles: c?.styles ?? [],
    platforms: (c?.platforms ?? []).map((x) => ({ platform: x.platform, followers: x.followers ? String(x.followers) : "", avgViews: x.avgViews ? String(x.avgViews) : "", url: x.url ?? "" })),
    femalePct: c?.audience?.femalePct !== undefined ? String(c.audience.femalePct) : "",
    ages: c?.audience?.ages ?? [],
    audienceNote: c?.audience?.note ?? "",
    dealTypes: c?.dealTypes ?? [],
    rateFrom: c?.rateFrom ? String(c.rateFrom) : "",
    availability: c?.availability ?? "open",
    line: p.contact.line,
    phone: p.contact.phone,
    email: p.contact.email,
  };
}

/** the same rule the server applies, so the checklist is right before saving */
function missingOf(f: Form): string[] {
  const out: string[] = [];
  if (f.name.trim().length < 2) out.push("name");
  if (f.bio.trim().length < PROFILE_MIN.bio) out.push("bio");
  if (f.categories.length < PROFILE_MIN.categories) out.push("categories");
  if (f.platforms.length < PROFILE_MIN.platforms) out.push("platforms");
  return out;
}

export function ProfileForm() {
  const user = useSession((s) => s.user);
  const { data, error } = useApi<HubProfile>("/v1/hub/profile");
  if (error && !data) return <Page narrow><p className="text-bad">{error}</p></Page>;
  if (!data || !user)
    return (
      <Page>
        <div className="mt-20 grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]" aria-busy>
          <Skeleton className="h-[60vh] rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl max-lg:hidden" />
        </div>
      </Page>
    );
  return <Editor first={data} user={user} />;
}

function Editor({ first, user }: { first: HubProfile; user: User }) {
  const [data, setData] = useState(first);
  const [f, setF] = useState<Form>(() => toForm(first, user.name, user.image ?? ""));
  const [saved, setSaved] = useState(() => JSON.stringify(f));
  const form = useRef<HTMLFormElement>(null);
  const submit = useSubmit();
  // the form has more than one button: the one that was pressed shows the work
  const [pressed, setPressed] = useState<"save" | "publish" | "hide">("save");
  const button = (which: typeof pressed, disabled?: boolean) => ({ ...(pressed === which ? submit.button : {}), disabled: submit.busy || disabled });
  const name = useHandleCheck(f.handle, data.creator?.handle);
  const c = useChecks<string>({
    handle: f.handle.length > 0 && f.handle.length < 3 ? "ชื่อลิงก์ต้องยาว 3 ถึง 24 ตัว" : name?.message,
    bio: f.bio.trim().length > 0 && tooShort(f.bio, PROFILE_MIN.bio),
    phone: badPhone(f.phone),
    email: badEmail(f.email),
    ...Object.fromEntries(f.platforms.map((r) => [`url-${r.platform}`, badLink(r.url)])),
  });
  const dirty = JSON.stringify(f) !== saved;
  // leaving with unsaved changes asks first
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const missing = useMemo(() => missingOf(f), [f]);
  const status = data.creator?.status ?? "draft";

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const setRow = (p: Platform, patch: Partial<Row>) => set("platforms", f.platforms.map((r) => (r.platform === p ? { ...r, ...patch } : r)));
  const togglePlatform = (p: Platform) =>
    set("platforms", f.platforms.some((r) => r.platform === p) ? f.platforms.filter((r) => r.platform !== p) : [...f.platforms, { platform: p, followers: "", avgViews: "", url: "" }]);

  const save = async (publish?: boolean) => {
    setPressed(publish === undefined ? "save" : publish ? "publish" : "hide");
    c.showAll();
    // a short introduction may be kept in a draft
    if (["handle", "phone", "email", ...f.platforms.map((r) => `url-${r.platform}`)].some((k) => c.wrong(k))) {
      submit.setError("ยังบันทึกไม่ได้ ดูช่องที่มีข้อความสีแดง");
      return focusFirstInvalid(form.current);
    }
    await submit.run(async () => {
      const out = await api<HubProfile>("/v1/hub/profile", {
        method: "PUT",
        body: {
          name: f.name,
          ...(f.handle ? { handle: f.handle } : {}),
          avatar: f.avatar,
          tagline: f.tagline,
          bio: f.bio,
          city: f.city,
          categories: f.categories,
          styles: f.styles,
          platforms: f.platforms.map((r) => ({ platform: r.platform, followers: Number(r.followers) || 0, avgViews: Number(r.avgViews) || 0, url: r.url.trim() })),
          audience: { femalePct: f.femalePct === "" ? null : Number(f.femalePct), ages: f.ages, note: f.audienceNote },
          dealTypes: f.dealTypes,
          rateFrom: Number(f.rateFrom) || 0,
          availability: f.availability,
          contact: { line: f.line, phone: f.phone, email: f.email },
          ...(publish !== undefined ? { publish } : {}),
        },
      });
      setData(out);
      const next = toForm(out, user.name, user.image ?? "");
      setF(next);
      setSaved(JSON.stringify(next));
      // the header and the job pages read the creator from the session
      if (out.creator) useSession.setState({ creator: out.creator });
    });
  };

  const published = status === "published";
  const canPublish = missing.length === 0;

  return (
    <Page>
      <PageHead
        title={published ? "โปรไฟล์ครีเอเตอร์" : "ลงทะเบียนครีเอเตอร์"}
        sub={
          published
            ? "นี่คือข้อมูลที่นายจ้างเห็น แก้ได้ตลอด บันทึกแล้วมีผลทันที"
            : "ข้อมูลชุดนี้คือสิ่งที่นายจ้างใช้ตัดสินใจจ้าง กรอกเท่าที่มีก่อนได้ บันทึกเป็นฉบับร่างแล้วกลับมาต่อทีหลังได้"
        }
        action={
          published && data.creator ? (
            <Link href={`/hire/creators/${data.creator.handle}`} className={buttonClass("line")}>
              ดูแบบที่นายจ้างเห็น <ArrowUpRight size={17} />
            </Link>
          ) : undefined
        }
      />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]">
        <form
          ref={form}
          noValidate
          className="min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Group title="ตัวตน" sub="ชื่อ รูป และคำแนะนำตัวสั้น ๆ ที่ขึ้นบนสุดของโปรไฟล์">
            <PicturePicker value={f.avatar} onChange={(v) => set("avatar", v)} userId={user.id} shape="round" label="ใส่รูปโปรไฟล์" />
            {/* the two inputs stay on one line while what is said under them comes and goes */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-y-0 sm:[&>*]:row-span-2 sm:[&>*]:grid sm:[&>*]:grid-rows-subgrid sm:[&>*>label]:self-end">
              <Field label="ชื่อที่ใช้ในวงการ" hint="ชื่อช่องหรือชื่อที่คนดูรู้จัก">
                <input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={60} className={inputClass} autoComplete="nickname" />
              </Field>
              <Field label="ชื่อลิงก์โปรไฟล์" hint={<>ลิงก์ของคุณ: edity/hire/creators/<b className="font-medium text-ink">{f.handle || "ชื่อลิงก์"}</b></>}
                {...c.field("handle")}
                error={c.error("handle") ?? (name?.message || null)}
                note={
                  <p role="status" className="mt-1 text-sm text-good empty:hidden">
                    {name?.ok && "ใช้ชื่อนี้ได้"}
                  </p>
                }
              >
                <input
                  {...c.input("handle")}
                  value={f.handle}
                  onChange={(e) => set("handle", e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 24))}
                  className={inputClass}
                  placeholder="a-z ตัวเลข จุด ขีดล่าง"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </Field>
            </div>
            <Field label="คำโปรย" hint="บรรทัดเดียวใต้ชื่อ บอกว่าคุณทำคลิปแนวไหนให้ใครดู" count={`${f.tagline.length}/80`} optional>
              <input value={f.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={80} className={inputClass} placeholder="เช่น รีวิวสกินแคร์ผิวแพ้ง่าย พูดตรง ไม่อวย" />
            </Field>
            <Field
              label="แนะนำตัว"
              hint="ทำคอนเทนต์แนวไหน จุดเด่นคืออะไร คนดูเป็นใคร รับงานแบบไหน"
              count={`${f.bio.trim().length}/600`}
              {...c.field("bio")}
            >
              <textarea {...c.input("bio")} value={f.bio} onChange={(e) => set("bio", e.target.value)} maxLength={600} rows={5} className={areaClass} />
            </Field>
            <BioDraft f={f} onUse={(p) => (p.tagline !== undefined ? set("tagline", p.tagline.slice(0, 80)) : set("bio", (p.bio ?? "").slice(0, 600)))} />
            <Field label="จังหวัดที่อยู่" hint="มีผลกับงานที่ต้องไปถ่ายที่ร้านหรือรับของด่วน" optional className="max-w-[320px]">
              <input value={f.city} onChange={(e) => set("city", e.target.value)} maxLength={60} className={inputClass} autoComplete="address-level1" />
            </Field>
          </Group>

          <Group title="แนวคอนเทนต์" sub="นายจ้างกรองหาครีเอเตอร์จากสองอย่างนี้ เลือกเฉพาะที่ทำจริง">
            <div>
              <p className="text-sm font-medium">
                หมวดที่ทำ <span className="tnum ml-1 text-xs font-normal text-muted">{f.categories.length}/4</span>
              </p>
              <div className="mt-2">
                <Chips label="หมวดที่ทำ" options={entries(MARKET_CATEGORIES)} value={f.categories} onChange={(v) => set("categories", v)} max={4} />
              </div>
            </div>
            <div>
              <p className="text-sm font-medium">
                สไตล์คลิป <span className="ml-1 text-xs font-normal text-muted">ไม่บังคับ</span>
                <span className="tnum ml-2 text-xs font-normal text-muted">{f.styles.length}/4</span>
              </p>
              <div className="mt-2">
                <Chips label="สไตล์คลิป" options={entries(CONTENT_STYLES)} value={f.styles} onChange={(v) => set("styles", v)} max={4} />
              </div>
            </div>
          </Group>

          <Group title="ช่องทางและยอดผู้ติดตาม" sub="เลือกช่องที่ลงงานจริง แล้วใส่ตัวเลขตามที่เห็นในช่อง นายจ้างเปิดลิงก์ไปเช็กได้ ตัวเลขที่ไม่ตรงทำให้เสียงานมากกว่าได้งาน">
            <Chips
              label="ช่องทางที่ลงงาน"
              options={entries(PLATFORMS)}
              value={f.platforms.map((r) => r.platform)}
              onChange={(v) => {
                const cur = f.platforms.map((r) => r.platform);
                const added = v.find((p) => !cur.includes(p));
                const removed = cur.find((p) => !v.includes(p));
                if (added) togglePlatform(added);
                else if (removed) togglePlatform(removed);
              }}
              render={(k, text) => (
                <>
                  <PlatformIcon p={k} size={14} decor /> {text}
                </>
              )}
            />
            {f.platforms.length > 0 && (
              <ul className="divide-y divide-line-2 border-t border-line-2">
                {f.platforms.map((r) => (
                  <li key={r.platform} className="grid grid-cols-1 gap-3.5 py-4 last:pb-0 sm:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
                    <p className="flex items-center gap-2 text-base font-medium sm:pb-3">
                      <PlatformIcon p={r.platform} size={18} decor /> {PLATFORMS[r.platform]}
                    </p>
                    <Field label="ผู้ติดตาม">
                      <NumberInput value={r.followers} onChange={(v) => setRow(r.platform, { followers: v })} suffix="คน" aria-label={`ผู้ติดตาม ${PLATFORMS[r.platform]}`} />
                    </Field>
                    <Field label="ยอดดูเฉลี่ยต่อคลิป" optional>
                      <NumberInput value={r.avgViews} onChange={(v) => setRow(r.platform, { avgViews: v })} suffix="ครั้ง" aria-label={`ยอดดูเฉลี่ย ${PLATFORMS[r.platform]}`} />
                    </Field>
                    <Field label="ลิงก์ช่อง" optional className="sm:col-span-2 sm:col-start-2" {...c.field(`url-${r.platform}`)}>
                      <input {...c.input(`url-${r.platform}`)} value={r.url} onChange={(e) => setRow(r.platform, { url: e.target.value })} maxLength={200} className={inputClass} placeholder="https://" inputMode="url" autoCapitalize="none" spellCheck={false} />
                    </Field>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          <Group title="คนดูของคุณ" sub="ไม่บังคับ แต่ช่วยให้นายจ้างและตัวช่วยหาครีเอเตอร์ของ Edity จับคู่งานได้ตรงขึ้น ดูได้จากหน้าสถิติของช่อง">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[200px_minmax(0,1fr)]">
              <Field label="สัดส่วนผู้หญิง" optional>
                <NumberInput value={f.femalePct} onChange={(v) => set("femalePct", v === "" ? "" : String(Math.min(100, Number(v))))} suffix="%" />
              </Field>
              <div>
                <p className="text-sm font-medium">
                  ช่วงอายุหลัก <span className="ml-1 text-xs font-normal text-muted">ไม่บังคับ</span>
                </p>
                <div className="mt-1.5">
                  <Chips label="ช่วงอายุหลัก" options={AGE_GROUPS.map((a) => [a, a] as const)} value={f.ages} onChange={(v) => set("ages", v)} />
                </div>
              </div>
            </div>
            <Field label="เล่าเพิ่มเกี่ยวกับคนดู" optional count={`${f.audienceNote.length}/160`}>
              <input value={f.audienceNote} onChange={(e) => set("audienceNote", e.target.value)} maxLength={160} className={inputClass} placeholder="เช่น ส่วนใหญ่เป็นคุณแม่มือใหม่ในต่างจังหวัด" />
            </Field>
          </Group>

          <Group title="การรับงาน">
            <div>
              <p className="text-sm font-medium">รูปแบบที่รับ</p>
              <p className="mt-0.5 text-sm text-ink-2">เลือกได้หลายแบบ นายจ้างที่จ่ายเป็นค่าคอมหรือส่งของแลกรีวิวจะเห็นว่าคุณรับหรือไม่</p>
              <div className="mt-2">
                <Chips label="รูปแบบที่รับ" options={entries(DEAL_TYPES)} value={f.dealTypes} onChange={(v) => set("dealTypes", v)} />
              </div>
            </div>
            <Field label="ราคาเริ่มต้นต่อคลิป" hint="เว้นว่างได้ ระบบจะใช้ราคาแพ็กเกจถูกสุดของบริการที่คุณลงแทน" optional>
              <NumberInput value={f.rateFrom} onChange={(v) => set("rateFrom", v)} suffix="บาท" className="max-w-[240px]" />
            </Field>
            <RateHelp f={f} onUse={(n) => set("rateFrom", String(n))} />
            <div>
              <p className="text-sm font-medium">ตอนนี้รับงานไหม</p>
              <div className="mt-2">
                <Chips
                  single
                  label="สถานะรับงาน"
                  options={(Object.keys(AVAILABILITY) as (keyof typeof AVAILABILITY)[]).map((k) => [k, AVAILABILITY[k].label] as const)}
                  value={[f.availability]}
                  onChange={(v) => set("availability", v[0])}
                />
              </div>
            </div>
          </Group>

          <Group title="ช่องทางติดต่อ" sub="ไม่แสดงในโปรไฟล์ นายจ้างจะเห็นก็ต่อเมื่อสั่งงานและชำระเงินเข้า Safe Pay แล้วเท่านั้น">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field label="LINE ID" optional>
                <input value={f.line} onChange={(e) => set("line", e.target.value)} maxLength={60} className={inputClass} autoCapitalize="none" spellCheck={false} />
              </Field>
              <Field label="เบอร์โทร" optional {...c.field("phone")}>
                <input {...c.input("phone")} value={f.phone} onChange={(e) => set("phone", e.target.value.replace(/[^\d+\- ]/g, ""))} maxLength={20} className={cn(inputClass, "tnum")} inputMode="tel" autoComplete="tel" />
              </Field>
              <Field label="อีเมลรับงาน" optional {...c.field("email")}>
                <input {...c.input("email")} value={f.email} onChange={(e) => set("email", e.target.value)} maxLength={120} className={inputClass} type="email" autoComplete="email" />
              </Field>
            </div>
          </Group>

          <SaveBar stick={dirty || !published} className="mt-5">
            {published ? (
              <Button type="submit" {...button("save", !dirty)}>
                บันทึก
              </Button>
            ) : (
              <>
                <Button type="button" className="max-sm:!px-4" onClick={() => void save(true)} {...button("publish", !canPublish)} title={canPublish ? undefined : "กรอกข้อที่จำเป็นให้ครบก่อน"}>
                  บันทึกและเปิดโปรไฟล์
                </Button>
                <Button type="submit" variant="line" className="max-sm:!px-4" {...button("save", !dirty)}>
                  บันทึกฉบับร่าง
                </Button>
              </>
            )}
            <SaveNote beside state={submit.note} error={submit.error} />
            {!published && !canPublish && !submit.error && (
              <span className="text-sm text-ink-2 @4xl:hidden">เหลืออีก {missing.length} ข้อก่อนเปิดโปรไฟล์ได้</span>
            )}
            {published && (
              <Button variant="quiet" size="sm" className="ml-auto" onClick={() => void save(false)} {...button("hide")}>
                ซ่อนโปรไฟล์ชั่วคราว
              </Button>
            )}
          </SaveBar>
        </form>

        <Card as="aside" aria-labelledby="need-h" className="hidden @4xl:sticky @4xl:top-28 @4xl:block low:static">
            <h2 id="need-h" className="text-lg font-semibold">{published ? "สถานะ" : "ต้องมีก่อนเปิดโปรไฟล์"}</h2>
            {published && (
              <p className="mt-1.5 flex items-center gap-2">
                <Mark kind="tick" className="text-good" /> นายจ้างค้นเจอได้
              </p>
            )}
            <ul className={cn("mt-3 grid gap-2.5 text-[0.9375rem]", published && "border-t border-line-2 pt-4")}>
              {Object.entries(PROFILE_FIELD).map(([k, label]) => {
                const done = !missing.includes(k);
                return (
                  <li key={k} className={cn("flex items-start gap-2.5", done ? "text-ink-2" : "font-medium")}>
                    <Mark kind={done ? "tick" : "wait"} className={cn("mt-0.5", done ? "text-good" : "text-n-500")} />
                    {label}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 border-t border-line-2 pt-4 text-sm text-ink-2">
              ที่เหลือไม่บังคับ แต่โปรไฟล์ที่บอกสไตล์คลิป คนดู และราคา จะถูกจับคู่กับงานได้ตรงกว่า
            </p>
            {published && missing.length > 0 && <p className="mt-3 text-sm text-bad">ถ้าบันทึกตอนนี้ โปรไฟล์จะกลับเป็นฉบับร่างจนกว่าจะกรอกครบ</p>}
        </Card>
      </div>
    </Page>
  );
}

const about = (f: Form) => ({
  niche: f.categories.map((c) => MARKET_CATEGORIES[c]).join(" และ "),
  style: f.styles.map((s) => CONTENT_STYLES[s]).join(", "),
  followers: Math.max(0, ...f.platforms.map((p) => Number(p.followers) || 0)),
  avgViews: Math.max(0, ...f.platforms.map((p) => Number(p.avgViews) || 0)),
});

/** an AI draft shown beside the field; it goes in only when the creator picks it */
function BioDraft({ f, onUse }: { f: Form; onUse: (p: { tagline?: string; bio?: string }) => void }) {
  const refreshCredits = useSession((s) => s.refreshCredits);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [draft, setDraft] = useState<Coach | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const write = async () => {
    if (!f.categories.length) return setErr("เลือกหมวดที่ทำด้านล่างก่อน AI จะได้เขียนตรงกับแนวของคุณ");
    setBusy(true);
    setErr(null);
    try {
      setDraft(await askCoach({ ...about(f), useAi: true }));
    } catch (e) {
      setErr((e as Error).message);
      if (outOfCredits(e)) openCheckout({ kind: "credits", heading: "เครดิต AI หมดแล้ว" });
    } finally {
      setBusy(false);
      void refreshCredits();
    }
  };

  return (
    <Offer
      text={
        <>
          นึกไม่ออก ให้ AI ร่างคำโปรยและแนะนำตัวให้เลือก <span className="text-n-700">ใช้เครดิตตามจริง</span>
        </>
      }
      action={
        <Button type="button" size="sm" variant="line" busy={busy} onClick={() => void write()}>
          {draft ? "ร่างใหม่" : "ให้ AI ช่วยร่าง"}
        </Button>
      }
    >
      {err && <Problem className="mt-2">{err}</Problem>}
      {draft && (
        <dl className="mt-3.5 grid gap-3.5 border-t border-[#bcd6f0] pt-3.5">
          {(
            [
              ["คำโปรย", draft.tagline, { tagline: draft.tagline }, f.tagline === draft.tagline.slice(0, 80)],
              ["แนะนำตัว", draft.bio, { bio: draft.bio }, f.bio === draft.bio.slice(0, 600)],
            ] as const
          ).map(([label, text, patch, used]) => (
            <div key={label} className="flex flex-wrap items-start gap-x-4 gap-y-1.5">
              <div className="min-w-0 flex-1 basis-[260px]">
                <dt className="text-sm text-n-700">{label}</dt>
                <dd className="text-[0.9375rem] leading-relaxed">{text}</dd>
              </div>
              <Button type="button" size="sm" variant="line" disabled={used} onClick={() => onUse(patch)}>
                {used ? "ใช้อยู่" : "ใช้ข้อความนี้"}
              </Button>
            </div>
          ))}
        </dl>
      )}
    </Offer>
  );
}

const RATE_ROWS: [keyof Rates, string][] = [
  ["organic", "รีวิวลงในช่องของคุณ"],
  ["ugc", "ทำคลิปให้แบรนด์ลงเอง"],
  ["threeHooksBundle", "คลิปเดียว ช่วงเปิด 3 แบบ"],
  ["sparkAds30d", "เพิ่มสิทธิ์ยิงโฆษณา 30 วัน"],
];

function RateHelp({ f, onUse }: { f: Form; onUse: (price: number) => void }) {
  const [r, setR] = useState<{ rates: Rates; followers: number; avgViews: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const work = async () => {
    const a = about(f);
    setBusy(true);
    setErr(null);
    try {
      setR({ rates: (await askCoach({ ...a, useAi: false })).rateCard, followers: a.followers, avgViews: a.avgViews });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Offer
      text="ไม่แน่ใจว่าควรตั้งเท่าไร ให้ Edity ประเมินจากผู้ติดตามและยอดดูที่กรอกไว้ ไม่ใช้เครดิต"
      action={
        <Button type="button" size="sm" variant="line" busy={busy} onClick={() => void work()}>
          {r ? "ประเมินใหม่" : "ช่วยประเมินราคา"}
        </Button>
      }
    >
      {err && <Problem className="mt-2">{err}</Problem>}
      {r && (
        <>
          <dl className="tnum mt-3.5 grid gap-x-8 gap-y-2 border-t border-[#bcd6f0] pt-3.5 text-[0.9375rem] sm:grid-cols-2">
            {RATE_ROWS.map(([k, label]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-n-700">{label}</dt>
                <dd className="font-semibold">
                  {k === "sparkAds30d" && "+"}
                  {baht(r.rates[k])}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" size="sm" variant="line" disabled={f.rateFrom === String(r.rates.ugc)} onClick={() => onUse(r.rates.ugc)}>
              ใช้ {baht(r.rates.ugc)} เป็นราคาเริ่มต้น
            </Button>
            <p className="tnum min-w-0 flex-1 basis-[240px] text-sm text-n-700">
              คิดจากผู้ติดตาม {r.followers.toLocaleString("th-TH")} คน ยอดดู {r.avgViews.toLocaleString("th-TH")} ครั้ง {RATES_NOTE}
            </p>
          </div>
        </>
      )}
    </Offer>
  );
}
