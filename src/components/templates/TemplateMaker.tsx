"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { ArrowRight, Music2, RotateCcw } from "lucide-react";
import { api, needsSignIn, outOfCredits, signInHref } from "@/lib/api/client";
import { runAI } from "@/lib/api/ai";
import { useSession } from "@/lib/api/session";
import type { Template } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES, type TemplateSpec } from "@/lib/ai/template-spec";
import { MUSIC_LIBRARY } from "@/lib/library/catalog";
import { FILTER_PRESETS } from "@/lib/editor/presets";
import { drawCover, drawPlaceholder } from "@/lib/templates/compile";
import { openTemplateInEditor } from "@/lib/templates/open";
import { cn } from "@/lib/util/format";
import { Note } from "@/components/ui/Note";
import { Button } from "@/components/ui/Button";
import { SampleTag } from "@/components/ui/Marks";

const IDEAS = [
  "รีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า",
  "พาเที่ยวคาเฟ่ 1 ร้าน เปิดด้วยหน้าร้าน ปิดด้วยเมนูเด็ด",
  "ก่อน-หลังใช้สกินแคร์ 7 วัน เน้นผลลัพธ์",
  "แกะกล่องแกดเจ็ต โชว์ 3 ฟีเจอร์ ราคาตอนท้าย",
];

/** any price above zero makes a template premium; what it costs in credits is set by the server */
const PREMIUM = 1;

export function TemplateMaker() {
  const router = useRouter();
  const params = useSearchParams();
  const user = useSession((s) => s.user);
  const [idea, setIdea] = useState(params.get("idea") ?? "");
  const [aspect, setAspect] = useState<"9:16" | "3:4">("9:16");
  const [seconds, setSeconds] = useState(20);
  const [spec, setSpec] = useState<TemplateSpec | null>(null);
  const [tweak, setTweak] = useState("");
  const [state, setState] = useState<"idle" | "making" | "opening" | "publishing">("idle");
  const [error, setError] = useState<string | null>(null);
  /** the AI needs an account: the error gets a link to sign in and come back here */
  const [signIn, setSignIn] = useState(false);
  const [noCredits, setNoCredits] = useState(false);
  const here = usePathname();
  const [premium, setPremium] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const ideaId = useId();


  const make = async (base?: TemplateSpec) => {
    const prompt = base ? tweak.trim() : idea.trim();
    if (!prompt) return setError(base ? "พิมพ์ว่าอยากปรับตรงไหน" : "พิมพ์ไอเดียเทมเพลตก่อน");
    setError(null);
    setSignIn(false);
    setNoCredits(false);
    setState("making");
    try {
      const r = await runAI<{ spec: TemplateSpec }>("template", { prompt, aspectRatio: aspect, seconds, base });
      setSpec(r.spec);
      setTitle(r.spec.title);
      setDesc(r.spec.description);
      setTweak("");
    } catch (e) {
      setError((e as Error).message);
      setSignIn(needsSignIn(e));
      setNoCredits(outOfCredits(e));
    } finally {
      setState("idle");
    }
  };

  const named = (s: TemplateSpec): TemplateSpec => ({ ...s, title: title.trim() || s.title, description: desc.trim() || s.description });

  const tryInEditor = async () => {
    if (!spec) return;
    setState("opening");
    await openTemplateInEditor(named(spec), title || spec.title);
    router.push("/editor");
  };

  const publish = async (publishIt: boolean) => {
    if (!spec) return;
    setState("publishing");
    setError(null);
    try {
      const s = named(spec);
      const t = await api<Template | { template: Template }>("/v1/templates", {
        body: { spec: s, title: s.title, description: s.description, price: premium ? PREMIUM : 0, cover: drawCover(s), publish: publishIt, fromAI: true },
      });
      const id = "template" in t ? t.template.id : t.id;
      router.push(publishIt ? `/templates/${id}` : "/account#templates");
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  };

  const thumbs = useMemo(
    () => (spec && typeof document !== "undefined" ? spec.slots.map((s, i) => drawPlaceholder(i, spec.slots.length, s.label, s.hint, spec.aspectRatio).url) : []),
    [spec],
  );
  const total = spec?.slots.reduce((a, s) => a + s.duration, 0) ?? 0;
  const song = spec && spec.music !== "none" ? MUSIC_LIBRARY.find((m) => m.id === spec.music) : undefined;

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-ink-2">
        <Link href="/templates" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          เทมเพลต
        </Link>{" "}
        / สร้างใหม่
      </nav>
      <h1 className="mt-3 text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.4rem]">เล่าไอเดีย แล้วให้ AI วางเทมเพลต</h1>
      <p className="mt-2 max-w-[62ch] text-ink-2">ยังไม่ต้องมีฟุตเทจ AI วางช่องถ่าย ข้อความ เสียงเอฟเฟกต์ และเพลงให้ แก้ต่อใน Editor ได้ เก็บไว้ใช้เองหรือตั้งราคาขายก็ได้</p>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* ---------- the brief ---------- */}
        <div>
          <label htmlFor={ideaId} className="text-[15px] font-semibold">
            ไอเดียของคุณ
          </label>
          <Note tone="lime" tilt={-0.6} className="mt-3 !p-0">
            <textarea
              id={ideaId}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              rows={5}
              placeholder="เช่น รีวิวเซรั่ม 3 ขั้น เปิดด้วยปัญหาผิว ปิดด้วยราคาโปร"
              className="block w-full resize-none bg-transparent px-4 pb-4 pt-5 font-hand text-[18px] leading-relaxed text-note-ink outline-none placeholder:text-note-ink/45"
            />
          </Note>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {IDEAS.map((x) => (
              <button key={x} type="button" onClick={() => setIdea(x)} className="rounded-full border border-line bg-white px-3 py-1 text-left text-[13px] text-ink-2 hover:border-n-400 hover:text-ink">
                {x}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Seg label="สัดส่วน" value={aspect} onChange={setAspect} options={[["9:16", "9:16 TikTok"], ["3:4", "3:4 Lemon8"]]} />
            <Seg label="ยาวราว" value={seconds} onChange={setSeconds} options={[[15, "15 วิ"], [20, "20 วิ"], [30, "30 วิ"], [45, "45 วิ"]]} />
          </div>
          <Button size="lg" className="mt-7 w-full sm:w-auto" onClick={() => void make()} disabled={state !== "idle"}>
            {state === "making" && !spec ? "AI กำลังวางเทมเพลต…" : spec ? "วางใหม่จากไอเดียนี้" : "ให้ AI วางเทมเพลต"}
            <ArrowRight size={18} />
          </Button>
          {error && (
            <p role="alert" className="mt-3 text-[14px] text-bad">
              {error}
              {signIn && (
                <>
                  {" "}
                  <Link href={signInHref(here)} className="font-semibold text-ink underline underline-offset-4">
                    เข้าสู่ระบบ
                  </Link>
                </>
              )}
              {noCredits && (
                <>
                  {" "}
                  <Link href="/account#credits" className="font-semibold text-ink underline underline-offset-4">
                    ดูเครดิต
                  </Link>
                </>
              )}
            </p>
          )}
        </div>

        {/* ---------- the result ---------- */}
        <div className="min-w-0">
          {!spec ? (
            <div className={cn("rounded-[20px] border border-line bg-white p-5 shadow-object", state === "making" && "animate-pulse")}>
              <p className="flex items-center gap-2 text-[15px] font-semibold">
                {state === "making" ? "กำลังวางช่องถ่ายทีละช่อง…" : "หน้าตาเทมเพลตที่ได้"}
                {state !== "making" && <SampleTag />}
              </p>
              <p className="mt-1 text-[13px] text-ink-2">จากไอเดีย “รีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า”</p>
              <ol className="mt-4 divide-y divide-line-2 border-y border-line-2 text-[14px]">
                {[
                  ["ฮุก ยิ้มถือลิปทั้ง 3 แท่ง", "“3 สีนี้ ทาแล้วหน้าสว่าง”", "1.6"],
                  ["สวอชสีที่ 1 บนแขน", "ชื่อสี + ราคา", "2.4"],
                  ["สวอชสีที่ 2", "ชื่อสี", "2.4"],
                  ["สวอชสีที่ 3", "ชื่อสี", "2.4"],
                  ["ทาจริง เทียบ 3 สี", "“ชอบสีไหน คอมเมนต์เลย”", "3"],
                  ["ชี้ตะกร้า", "“กดตะกร้าด้านล่าง”", "2"],
                ].map(([label, text, sec], n) => (
                  <li key={label} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-3 py-2">
                    <span className="tnum text-[12px] text-muted">{n + 1}</span>
                    <span className="min-w-0">
                      <span className="block">{label}</span>
                      <span className="block text-[12px] text-ink-2">ข้อความ: {text}</span>
                    </span>
                    <span className="tnum text-[12px] text-muted">{sec} วิ</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-[13px] text-ink-2">ทุกช่องมีคำแนะนำว่าต้องถ่ายอะไร พร้อมเสียงเอฟเฟกต์ตรงจังหวะและเพลงประกอบ</p>
            </div>
          ) : (
            <div className={cn(state === "making" && "opacity-50")}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[15px] font-semibold">
                  {spec.slots.length} ช่อง · {Math.round(total)} วิ · {TEMPLATE_CATEGORIES[spec.category]}
                </p>
                <p className="flex items-center gap-1.5 text-[13px] text-ink-2">
                  <Music2 size={14} /> {song?.label ?? "ไม่ใส่เพลง"} · โทน{FILTER_PRESETS[spec.filterPreset]?.label ?? "ปกติ"}
                </p>
              </div>
              <ol className="-mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
                {spec.slots.map((s, i) => (
                  <li key={i} className="w-[124px] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbs[i]} alt={`ช่อง ${i + 1}: ${s.label}`} className="w-full rounded-[12px] ring-1 ring-ink/70" style={{ aspectRatio: spec.aspectRatio === "3:4" ? "3/4" : "9/16" }} />
                    <p className="tnum mt-1.5 text-[12px] text-muted">{s.duration.toFixed(1)} วิ</p>
                    <ul className="mt-1 space-y-1">
                      {spec.texts
                        .filter((x) => x.slot === i)
                        .map((x, j) => (
                          <li key={j} className="rounded-[6px] bg-n-50 px-1.5 py-0.5 text-[12px] leading-snug ring-1 ring-line">
                            {x.text}
                          </li>
                        ))}
                    </ul>
                  </li>
                ))}
              </ol>

              <form
                className="mt-4 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void make(spec);
                }}
              >
                <input
                  value={tweak}
                  onChange={(e) => setTweak(e.target.value)}
                  aria-label="ปรับเทมเพลต"
                  placeholder="ปรับต่อ เช่น เพิ่มช่องโชว์ราคา ตัดให้เหลือ 15 วิ"
                  className="h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-[15px] outline-none placeholder:text-muted focus:border-sky-deep"
                />
                <Button type="submit" variant="line" disabled={state !== "idle"}>
                  <RotateCcw size={15} /> ปรับ
                </Button>
              </form>

              <div className="mt-8 grid gap-4 border-t border-line-2 pt-6 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  ชื่อเทมเพลต
                  <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} className="mt-1.5 h-11 w-full rounded-[12px] border border-line bg-white px-3.5 text-[15px] font-normal outline-none focus:border-sky-deep" />
                </label>
                <fieldset>
                  <legend className="text-sm font-medium">ใครใช้ได้</legend>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-[12px] border border-line bg-white p-1">
                    {(
                      [
                        [false, "ทุกคน ฟรี"],
                        [true, "พรีเมียม"],
                      ] as const
                    ).map(([v, label]) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={premium === v}
                        onClick={() => setPremium(v)}
                        className={cn("h-9 rounded-[9px] text-[14.5px] transition-colors", premium === v ? "bg-ink font-semibold text-white" : "text-ink-2 hover:bg-n-50")}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="block text-sm font-medium sm:col-span-2">
                  เหมาะกับคลิปแบบไหน
                  <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={160} className="mt-1.5 h-11 w-full rounded-[12px] border border-line bg-white px-3.5 text-[15px] font-normal outline-none focus:border-sky-deep" />
                </label>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button onClick={() => void tryInEditor()} disabled={state !== "idle"}>
                  {state === "opening" ? "กำลังเปิด Editor…" : "ลองใช้ใน Editor"}
                </Button>
                {user ? (
                  <>
                    <Button variant="sky" onClick={() => void publish(true)} disabled={state !== "idle"}>
                      {state === "publishing" ? "กำลังเผยแพร่…" : premium ? "เผยแพร่แบบพรีเมียม" : "เผยแพร่ให้ใช้ฟรี"}
                    </Button>
                    <Button variant="quiet" onClick={() => void publish(false)} disabled={state !== "idle"}>
                      เก็บไว้ใช้เอง
                    </Button>
                  </>
                ) : (
                  <Link href={signInHref("/templates/new")} className="inline-flex h-11 items-center rounded-full px-4 text-[15px] font-medium text-sky-deep hover:underline">
                    เข้าสู่ระบบเพื่อเผยแพร่
                  </Link>
                )}
              </div>
              {premium && (
                <p className="mt-2.5 max-w-[60ch] text-[13.5px] text-ink-2">
                  คนที่ใช้แพ็กเกจฟรีปลดล็อกด้วยเครดิต สมาชิก Pro ใช้ได้เลย คุณได้ส่วนแบ่งเป็นเงินตามจำนวนสมาชิก Pro ที่ใช้เทมเพลตนี้ตัดคลิปจนเสร็จในแต่ละเดือน
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Seg<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[13px] text-ink-2">{label}</span>
      <div className="flex rounded-full border border-line bg-white p-0.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={cn("rounded-full px-3 py-1 text-[13px] transition-colors", value === v ? "bg-n-100 font-semibold text-ink" : "text-ink-2 hover:text-ink")}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
