"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { FEES, MARKET_CATEGORIES, PLATFORMS, REMOVED_NOTES, type HubProfile, type MarketCategory, type Platform, type Service } from "@/lib/api/types";
import { baht, cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SaveBar } from "@/components/ui/SaveBar";
import { PlatformIcon } from "@/components/ui/Platform";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Problem } from "@/components/workspace/Modal";
import { askCoach, myFeePct, RATES_NOTE } from "./finance/rates";
import { Offer } from "./Offer";
import { areaClass, Chips, Empty, Field, focusFirstInvalid, Group, inputClass, NumberInput, PicturePicker, SaveNote } from "@/components/workspace/form";

type Pack = { name: string; description: string; price: string; days: string; revisions: string; deliverables: string; usageRights: string };
type Form = { title: string; category: MarketCategory; platforms: Platform[]; cover: string; description: string; packages: Pack[]; faq: { q: string; a: string }[] };

const TIER = ["เริ่มต้น", "มาตรฐาน", "จัดเต็ม"];
const entries = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];
const emptyPack = (i: number): Pack => ({ name: TIER[i], description: "", price: "", days: "7", revisions: "1", deliverables: "", usageRights: "" });

function toForm(s?: Service, p?: HubProfile): Form {
  if (!s)
    return {
      title: "",
      category: p?.creator?.categories[0] ?? "beauty",
      platforms: p?.creator?.platforms.slice(0, 1).map((x) => x.platform) ?? [],
      cover: "",
      description: "",
      packages: [emptyPack(0)],
      faq: [],
    };
  return {
    title: s.title,
    category: s.category,
    platforms: s.platforms,
    cover: s.cover,
    description: s.description,
    packages: s.packages.map((k) => ({
      name: k.name,
      description: k.description,
      price: String(k.price),
      days: String(k.days),
      revisions: String(k.revisions),
      deliverables: k.deliverables.join("\n"),
      usageRights: k.usageRights,
    })),
    faq: s.faq,
  };
}

/** what stops this form from being saved, in the order the fields appear */
function problems(f: Form): string[] {
  const out: string[] = [];
  if (f.title.trim().length < 8) out.push("ชื่อบริการอย่างน้อย 8 ตัวอักษร");
  if (!f.platforms.length) out.push("เลือกช่องทางที่จะลงงานอย่างน้อยหนึ่งที่");
  if (f.description.trim().length < 30) out.push("รายละเอียดบริการอย่างน้อย 30 ตัวอักษร");
  f.packages.forEach((p, i) => {
    const n = Number(p.price);
    if (!(n >= 100 && n <= 1_000_000)) out.push(`แพ็กเกจ ${i + 1}: ราคา 100 ถึง 1,000,000 บาท`);
    if (!p.deliverables.trim()) out.push(`แพ็กเกจ ${i + 1}: บอกว่าลูกค้าได้อะไรอย่างน้อยหนึ่งข้อ`);
  });
  return out;
}

/** three sizes of the same job, priced by Edity's formula from the biggest channel on the profile */
async function threePacks(f: Form, profile: HubProfile): Promise<Pack[]> {
  const top = Math.max(0, ...(profile.creator?.platforms ?? []).map((x) => x.followers));
  const views = Math.max(0, ...(profile.creator?.platforms ?? []).map((x) => x.avgViews));
  const { rateCard: r } = await askCoach({ niche: MARKET_CATEGORIES[f.category], followers: top, avgViews: views, useAi: false });
  const where = f.platforms[0] ? PLATFORMS[f.platforms[0]] : "ช่องของฉัน";
  return [
    { ...emptyPack(0), price: String(r.ugc), deliverables: "คลิปแนวตั้ง 1 คลิป ส่งเป็นไฟล์ให้แบรนด์ลงเอง", usageRights: "ไม่รวม", description: "ได้คลิปไปลงช่องของแบรนด์เอง" },
    { ...emptyPack(1), price: String(r.organic), deliverables: `คลิปแนวตั้ง 1 คลิป ลงใน ${where}`, usageRights: "ไม่รวม", description: "รีวิวให้คนดูในช่องของฉันเห็น" },
    { ...emptyPack(2), price: String(r.threeHooksBundle + r.sparkAds30d), days: "10", revisions: "2", deliverables: `คลิปแนวตั้ง 1 คลิป ลงใน ${where}\nช่วงเปิดคลิป 3 แบบให้เลือกใช้`, usageRights: "ยิงโฆษณาได้ 30 วัน", description: "สำหรับแบรนด์ที่จะยิงโฆษณาต่อ" },
  ];
}

const Loading = () => (
  <Page>
    <div className="mt-24 grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]" aria-busy>
      <div className="h-[60vh] animate-pulse rounded-3xl bg-ink/5" />
      <div className="h-52 animate-pulse rounded-3xl bg-ink/5 max-lg:hidden" />
    </div>
  </Page>
);

/** a new service starts from the profile's first category and channel */
export function ServiceNew() {
  const { data: profile, error } = useApi<HubProfile>("/v1/hub/profile");
  if (error) return <Page><Problem>{error}</Problem></Page>;
  if (!profile) return <Loading />;
  return <ServiceForm profile={profile} />;
}

export function ServiceEdit() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useApi<{ items: Service[] }>("/v1/hub/services");
  const { data: profile } = useApi<HubProfile>("/v1/hub/profile");
  const s = data?.items.find((x) => x.id === id);
  if (error) return <Page><Problem>{error}</Problem></Page>;
  if (!data || !profile) return <Loading />;
  if (!s)
    return (
      <Page>
        <Empty icon="store" title="ไม่พบบริการนี้ในบัญชีของคุณ" action={<ButtonLink href="/hub/services">กลับไปรายการบริการ</ButtonLink>} />
      </Page>
    );
  if (s.removedAt)
    return (
      <Page>
        <Empty icon="store" title={s.title} action={<ButtonLink href="/hub/services">กลับไปรายการบริการ</ButtonLink>}>
          {REMOVED_NOTES.service}
        </Empty>
      </Page>
    );
  return <ServiceForm key={s.id} service={s} profile={profile} />;
}

function ServiceForm({ service, profile }: { service?: Service; profile: HubProfile }) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const [f, setF] = useState<Form>(() => toForm(service, profile));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const fee = myFeePct(user);
  const [pricing, setPricing] = useState<{ busy?: boolean; err?: string; before?: Pack[] }>({});

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    if (state !== "saving") setState("idle");
  };
  const setPack = (i: number, patch: Partial<Pack>) => set("packages", f.packages.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const bad = problems(f);
  const titleBad = tried && f.title.trim().length < 8;
  const descBad = tried && f.description.trim().length < 30;
  const profileOpen = profile.creator?.status === "published";
  const live = service?.status === "published";

  const suggest = async () => {
    setPricing({ busy: true });
    try {
      const packs = await threePacks(f, profile);
      setPricing({ before: f.packages });
      set("packages", packs);
    } catch (e) {
      setPricing({ err: (e as Error).message });
    }
  };

  const save = async (publish: boolean) => {
    setTried(true);
    if (bad.length) {
      setState("error");
      setErr("ยังกรอกไม่ครบ ดูรายการด้านล่าง");
      focusFirstInvalid(form.current);
      return;
    }
    setState("saving");
    setErr(null);
    const body = {
      title: f.title,
      category: f.category,
      platforms: f.platforms,
      cover: f.cover,
      description: f.description,
      packages: f.packages.map((p) => ({
        name: p.name,
        description: p.description,
        price: Number(p.price),
        days: Number(p.days) || 7,
        revisions: Number(p.revisions) || 0,
        deliverables: p.deliverables.split("\n").map((x) => x.trim()).filter(Boolean),
        usageRights: p.usageRights,
      })),
      faq: f.faq.filter((x) => x.q.trim() && x.a.trim()),
      ...(publish ? { publish: true } : {}),
    };
    try {
      if (service) await api(`/v1/hub/services/${service.id}`, { method: "PUT", body });
      else await api("/v1/hub/services", { method: "POST", body });
      router.push("/hub/services");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
      setState("error");
    }
  };

  if (!user) return null;

  return (
    <Page>
      <Link href="/hub/services" className="-ml-1.5 -mt-2 mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-n-700 hover:text-ink hover:underline">
        <ChevronLeft size={18} /> บริการที่ขาย
      </Link>
      <PageHead title={service ? "แก้ไขบริการ" : "ลงบริการใหม่"} sub={service ? undefined : "หนึ่งบริการคือหนึ่งอย่างที่คุณรับทำ ถ้ารับหลายแบบ แยกเป็นหลายบริการจะหาเจอง่ายกว่า"} />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]">
      <form
        ref={form}
        className="min-w-0"
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <Group title="บริการนี้คืออะไร">
          <Field label="ชื่อบริการ" hint="บอกสิ่งที่ลูกค้าได้ เช่น รีวิวสกินแคร์ลง TikTok 1 คลิป พร้อมปักตะกร้า" count={`${f.title.length}/100`} error={titleBad ? "อย่างน้อย 8 ตัวอักษร" : null}>
            <input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={100} aria-invalid={titleBad || undefined} className={inputClass} />
          </Field>
          <div>
            <p className="text-sm font-medium">หมวด</p>
            <div className="mt-2">
              <Chips single label="หมวด" options={entries(MARKET_CATEGORIES)} value={[f.category]} onChange={(v) => set("category", v[0])} />
            </div>
          </div>
          <div>
            <p className="text-sm font-medium">ลงงานที่ช่องไหน</p>
            <div className="mt-2">
              <Chips
                label="ช่องทางที่ลงงาน"
                options={entries(PLATFORMS)}
                value={f.platforms}
                onChange={(v) => set("platforms", v)}
                max={4}
                render={(k, text) => (
                  <>
                    <PlatformIcon p={k} size={14} decor /> {text}
                  </>
                )}
              />
            </div>
          </div>
          <Field label="รายละเอียด" hint="ทำอะไรให้บ้าง ขั้นตอนเป็นอย่างไร ต้องการอะไรจากลูกค้า (สินค้า บรีฟ ข้อห้าม)" count={`${f.description.trim().length}/3000`} error={descBad ? "อย่างน้อย 30 ตัวอักษร" : null}>
            <textarea value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={3000} rows={7} aria-invalid={descBad || undefined} className={areaClass} />
          </Field>
          <div>
            <p className="text-sm font-medium">
              รูปปก <span className="ml-1 text-xs font-normal text-muted">ไม่บังคับ</span>
            </p>
            <p className="mt-0.5 text-sm text-ink-2">ภาพจากคลิปที่เคยทำ ช่วยให้นายจ้างเห็นงานก่อนกดเข้ามา</p>
            <PicturePicker className="mt-2" value={f.cover} onChange={(v) => set("cover", v)} userId={user.id} label="ใส่รูปปก" />
          </div>
        </Group>

        <Group
          title="แพ็กเกจและราคา"
          sub={`ใส่ได้ 1 ถึง 3 แบบ ราคาที่ตั้งคือราคาที่นายจ้างเห็น คุณได้รับหลังหักค่าบริการ ${fee}% เมื่องานจบ`}
        >
          <Offer
            text={pricing.before ? "ใส่ให้แล้ว 3 แพ็กเกจ แก้ราคาและรายละเอียดได้ทุกช่อง" : "ยังไม่แน่ใจเรื่องราคา ให้ Edity เสนอ 3 แพ็กเกจจากผู้ติดตามและยอดดูในโปรไฟล์ของคุณ"}
            action={
              pricing.before ? (
                <Button
                  type="button"
                  size="sm"
                  variant="line"
                  onClick={() => {
                    set("packages", pricing.before!);
                    setPricing({});
                  }}
                >
                  กลับไปแบบเดิม
                </Button>
              ) : (
                <Button type="button" size="sm" variant="line" disabled={pricing.busy} onClick={() => void suggest()}>
                  {pricing.busy ? "กำลังคิดราคา…" : "ช่วยตั้ง 3 แพ็กเกจ"}
                </Button>
              )
            }
          >
            <p className="mt-2 text-sm text-n-700">{RATES_NOTE}</p>
            {pricing.err && <Problem className="mt-2">{pricing.err}</Problem>}
          </Offer>
          {f.packages.map((p, i) => {
            const price = Number(p.price) || 0;
            return (
              <fieldset key={i} className={cn("grid grid-cols-1 gap-5", i > 0 && "border-t border-line-2 pt-5")}>
                <legend className="float-left -mb-2 flex min-h-11 w-full items-center gap-3 text-lg font-semibold">
                  แพ็กเกจ {i + 1}
                  {f.packages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => set("packages", f.packages.filter((_, j) => j !== i))}
                      className="-mr-3 ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-normal text-ink-2 transition-colors hover:bg-bad-tint hover:text-bad"
                    >
                      <Trash2 size={16} /> เอาแพ็กเกจนี้ออก
                    </button>
                  )}
                </legend>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_170px]">
                  <Field label="ชื่อแพ็กเกจ">
                    <input value={p.name} onChange={(e) => setPack(i, { name: e.target.value })} maxLength={40} className={inputClass} />
                  </Field>
                  <Field label="ราคา" error={tried && !(price >= 100 && price <= 1_000_000) ? "100 ถึง 1,000,000 บาท" : null}>
                    <NumberInput value={p.price} onChange={(v) => setPack(i, { price: v })} suffix="บาท" aria-invalid={(tried && !(price >= 100 && price <= 1_000_000)) || undefined} />
                  </Field>
                </div>
                {price >= 100 && (
                  <p className="tnum -mt-2 text-sm text-ink-2">
                    คุณได้รับ {baht(Math.round(price * (1 - fee / 100)))} นายจ้างจ่าย {baht(Math.round(price * (1 + FEES.buyerPct / 100)))} (รวมค่าบริการฝั่งนายจ้าง {FEES.buyerPct}%)
                  </p>
                )}
                <Field label="ลูกค้าได้อะไร" hint="บรรทัดละหนึ่งข้อ เช่น คลิปแนวตั้ง 30-45 วินาที 1 คลิป" error={tried && !p.deliverables.trim() ? "ใส่อย่างน้อยหนึ่งข้อ" : null}>
                  <textarea value={p.deliverables} onChange={(e) => setPack(i, { deliverables: e.target.value })} rows={3} aria-invalid={(tried && !p.deliverables.trim()) || undefined} className={areaClass} />
                </Field>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <Field label="ส่งงานภายใน">
                    <NumberInput value={p.days} onChange={(v) => setPack(i, { days: v === "" ? "" : String(Math.min(90, Number(v))) })} suffix="วัน" />
                  </Field>
                  <Field label="แก้งานได้">
                    <NumberInput value={p.revisions} onChange={(v) => setPack(i, { revisions: v === "" ? "" : String(Math.min(10, Number(v))) })} suffix="ครั้ง" placeholder="0" />
                  </Field>
                  <Field label="สิทธิ์ยิงโฆษณา" optional className="max-sm:col-span-2">
                    <input value={p.usageRights} onChange={(e) => setPack(i, { usageRights: e.target.value })} maxLength={120} className={inputClass} placeholder="เช่น 30 วัน หรือ ไม่รวม" />
                  </Field>
                </div>
                <p className="-mt-2 text-sm text-ink-2">สิทธิ์ยิงโฆษณาคือ แบรนด์นำคลิปของคุณไปใช้เป็นโฆษณาได้นานแค่ไหน ถ้าไม่รวมในราคา ให้เขียนว่า ไม่รวม</p>
                <Field label="คำอธิบายสั้น" optional count={`${p.description.length}/200`}>
                  <input value={p.description} onChange={(e) => setPack(i, { description: e.target.value })} maxLength={200} className={inputClass} placeholder="แพ็กเกจนี้เหมาะกับใคร" />
                </Field>
              </fieldset>
            );
          })}
          {f.packages.length < 3 && (
            <div>
              <Button type="button" variant="line" size="sm" onClick={() => set("packages", [...f.packages, emptyPack(f.packages.length)])}>
                <Plus size={16} /> เพิ่มแพ็กเกจ
              </Button>
            </div>
          )}
        </Group>

        <Group title="คำถามที่ลูกค้าถามบ่อย" sub="ไม่บังคับ ตอบไว้ก่อนช่วยลดการถามซ้ำ เช่น ต้องส่งสินค้าไปที่ไหน รับสินค้ากลุ่มไหนบ้าง">
          {f.faq.map((x, i) => (
            <div key={i} className="grid grid-cols-1 gap-2">
              <div className="flex items-center gap-2">
                <input
                  value={x.q}
                  onChange={(e) => set("faq", f.faq.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)))}
                  maxLength={120}
                  className={inputClass}
                  placeholder="คำถาม"
                  aria-label={`คำถามที่ ${i + 1}`}
                />
                <button type="button" onClick={() => set("faq", f.faq.filter((_, j) => j !== i))} aria-label={`ลบคำถามที่ ${i + 1}`} className="grid size-12 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-bad-tint hover:text-bad">
                  <Trash2 size={18} />
                </button>
              </div>
              <textarea
                value={x.a}
                onChange={(e) => set("faq", f.faq.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))}
                maxLength={400}
                rows={2}
                className={areaClass}
                placeholder="คำตอบ"
                aria-label={`คำตอบที่ ${i + 1}`}
              />
            </div>
          ))}
          {f.faq.length < 6 && (
            <div>
              <Button type="button" variant="line" size="sm" onClick={() => set("faq", [...f.faq, { q: "", a: "" }])}>
                <Plus size={16} /> เพิ่มคำถาม
              </Button>
            </div>
          )}
        </Group>

        {tried && bad.length > 0 && (
          <ul role="alert" className="mt-5 grid gap-1 rounded-2xl bg-bad-tint px-4 py-3 text-sm text-bad">
            {bad.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}

        <SaveBar className="mt-5">
          {live ? (
            <Button type="submit" disabled={state === "saving"}>
              บันทึก
            </Button>
          ) : (
            <>
              <Button type="button" disabled={state === "saving" || !profileOpen} onClick={() => void save(true)}>
                บันทึกและเปิดขาย
              </Button>
              <Button type="submit" variant="line" disabled={state === "saving"}>
                บันทึกฉบับร่าง
              </Button>
            </>
          )}
          <SaveNote state={state} error={err} />
          {!live && !profileOpen && (
            <span className="text-sm text-ink-2">
              เปิดขายได้เมื่อ{" "}
              <Link href="/hub/profile" className="font-medium text-sky-deep hover:text-ink hover:underline">
                เปิดโปรไฟล์
              </Link>{" "}
              แล้ว
            </span>
          )}
        </SaveBar>
      </form>

      {/* what the buyer will see, and what reaches the creator: it stays in view while the prices are typed */}
      <Card as="aside" aria-labelledby="sum-h" className="hidden @4xl:sticky @4xl:top-28 @4xl:block low:static">
        <h2 id="sum-h" className="line-clamp-2 text-lg font-semibold">
          {f.title.trim() || "ยังไม่ได้ตั้งชื่อบริการ"}
        </h2>
        <p className="mt-0.5 text-sm text-ink-2">{MARKET_CATEGORIES[f.category]}</p>
        <ul className="mt-3 divide-y divide-line-2 border-t border-line-2">
          {f.packages.map((p, i) => {
            const price = Number(p.price) || 0;
            return (
              <li key={i} className="flex items-start justify-between gap-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name.trim() || `แพ็กเกจ ${i + 1}`}</span>
                  <span className="tnum block text-sm text-ink-2">
                    ส่งใน {Number(p.days) || 7} วัน แก้ได้ {Number(p.revisions) || 0} ครั้ง
                  </span>
                </span>
                <span className="tnum shrink-0 text-right">
                  <span className="block text-lg font-semibold leading-6">{price ? baht(price) : <span className="text-sm font-normal text-ink-2">ยังไม่ใส่ราคา</span>}</span>
                  {price >= 100 && <span className="block text-sm text-ink-2">คุณได้รับ {baht(Math.round(price * (1 - fee / 100)))}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
      </div>
    </Page>
  );
}
