"use client";

/**
 * The desk: reference clip → what Edity reads from it (notes) → the clip to edit → result.
 * Or, in "Edity คิดและตัดคลิปให้" mode: a note (typed or picked) + look chips → the clip → result.
 * Used as the home page's working action and as the studio's compose step.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Film, ImagePlus, Layers, PencilLine, Plus, Upload, X } from "lucide-react";
import { cn } from "@/lib/util/format";
import { DEFAULT_OPTIONS, PICTURE_ACCEPT, handOver, handOverOverlays, isPlaceablePicture, isVideo, shrinkPicture, type DeskMode, type DeskOptions, type Intake, type Platform } from "@/lib/studio/intake";
import { MAX_USER_OVERLAYS, MAX_USER_PICTURES, STYLE_PRESETS, type AITier, type StylePreset } from "@/lib/ai/contracts";
import type { TierTypicalCredits } from "@/lib/api/types";
import { aiStatus } from "@/lib/api/ai";
import { useSession } from "@/lib/api/session";
import { loadImageOptions } from "@/lib/ai/images";
import { Note, type NoteTone } from "@/components/ui/Note";
import { Phone } from "@/components/ui/Phone";
import { SampleTag } from "@/components/ui/Marks";
import { Button } from "@/components/ui/Button";
import { useReducedMotion } from "@/components/mascot/motion";

/** what the user's own pictures add to an edit, in credits: base + each × pictures (GET /v1/ai/status) */
type PictureCost = { base: number; each: number; max: number };
const pictureCredits = (c: PictureCost, n: number) => Math.max(1, Math.round(c.base + c.each * n));

/** what Edity read from the sample reference (illustrative, labelled ตัวอย่าง) */
const SAMPLE_TRAITS: { text: string; tone: NoteTone; tilt: number; region?: { top: string; left: string; width: string; height: string } }[] = [
  { text: "เฮดไลน์ขาวบนสุด ตัวเลขสำคัญเป็นสีเหลือง", tone: "sky", tilt: -1.6, region: { top: "10.5%", left: "18%", width: "64%", height: "7%" } },
  { text: "ซับคำสั้น ๆ ขาวขอบดำ วางกลางค่อนล่าง", tone: "lime", tilt: 1.2, region: { top: "69.5%", left: "36%", width: "28%", height: "7%" } },
  { text: "โลโก้เล็กมุมขวาบนตลอดคลิป", tone: "white", tilt: -0.8, region: { top: "3.5%", left: "70%", width: "27%", height: "5.5%" } },
  { text: "ตัดเงียบทิ้งหมด ช็อตละราว 2 วิ", tone: "sky", tilt: 1.8 },
];

const WILL_READ = ["เฮดไลน์และซับวางตรงไหน", "ฟอนต์ สี และตัวหนังสือขยับยังไง", "จังหวะตัด ช็อตยาวแค่ไหน", "ภาพประกอบ เพลง เสียงป๊อป"];

/** tap one instead of typing */
const EXAMPLES = [
  "ตัดรีวิวน้ำหอมให้วัยรุ่น เน้นว่ากลิ่นติดทน ขึ้นโน้ตกลิ่นทีละตัว",
  "ทำคลิปขายของ ใส่ราคา 290 บาท ปิดท้ายชวนกดตะกร้า",
  "ตัดเอ่อ อ่า กับช่วงเงียบออก ใส่ซับให้อ่านง่าย",
  "รีวิวลิปหลายสี ขึ้นชื่อสีทุกครั้งที่เปลี่ยน ใส่เสียงป๊อปสนุก ๆ",
];

const VIBES: { id: StylePreset | null; label: string }[] = [
  { id: null, label: "ให้ Edity เลือกเอง" },
  { id: "kol-review", label: "ป้ายยา KOL ไวรัล" },
  { id: "beauty-glam", label: "บิวตี้ / น้ำหอมหรู" },
  { id: "teen-fast", label: "วัยรุ่นเร็วปัง" },
  { id: "tiktok-shop", label: "ขายของ TikTok Shop" },
  { id: "honest-review", label: "รีวิวจริงใจ" },
  { id: "lemon8-minimal", label: "Lemon8 มินิมอล" },
];

const LENGTHS = [
  { v: 0, label: "อัตโนมัติ" },
  { v: 15, label: "15 วิ" },
  { v: 30, label: "30 วิ" },
  { v: 60, label: "60 วิ" },
];

export interface SavedStyleChip {
  id: string;
  name: string;
  notes: string[];
}

export function StyleDesk({
  onSubmit,
  onManual,
  initialMode = "reference",
  onModeChange,
  submitting,
  compact,
  saved = [],
  initialBrief = "",
}: {
  onSubmit: (i: Intake) => void;
  /** "edit it myself": open the editor (with the chosen clips, if any) */
  onManual?: (i: Intake) => void;
  initialMode?: DeskMode;
  /** the page around the desk words its heading for the chosen way of working */
  onModeChange?: (m: DeskMode) => void;
  submitting?: boolean;
  compact?: boolean;
  /** styles the signed-in user saved before */
  saved?: SavedStyleChip[];
  /** text brought from another page (a script, a client's brief) */
  initialBrief?: string;
}) {
  const [mode, setMode] = useState<DeskMode>(initialMode);
  // known only after the stored token was checked: no hint flashes for signed-in creators
  const signedOut = useSession((s) => s.ready && !s.user);
  const account = useSession((s) => s.user);
  const [cost, setCost] = useState<{
    bonus: number;
    clip: number;
    reference: number;
    tiers?: Record<AITier, TierTypicalCredits>;
    proDiscountPct: number;
    pictures?: PictureCost;
    overlays?: PictureCost;
  } | null>(null);
  const still = useReducedMotion();
  const [opts, setOpts] = useState<DeskOptions>(DEFAULT_OPTIONS);
  const set = (patch: Partial<DeskOptions>) => setOpts((o) => ({ ...o, ...patch }));
  const [imageReady, setImageReady] = useState<{ gemini: boolean; openai: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    aiStatus()
      .then((s) => {
        if (!live) return;
        setImageReady(s.images ? { gemini: s.images.gemini, openai: s.images.openai } : { gemini: s.configured, openai: false });
        if (s.credits) {
          const pictures = s.credits.typical.pictures;
          const overlays = s.credits.typical.overlays;
          setCost({
            bonus: s.credits.signupBonus,
            clip: s.credits.typical.clip,
            reference: s.credits.typical.clipWithReference,
            tiers: s.credits.typical.tiers,
            proDiscountPct: s.credits.proDiscountPct ?? 0,
            pictures: pictures && pictures.each > 0 ? pictures : undefined,
            overlays: overlays && overlays.each > 0 ? overlays : undefined,
          });
        }
      })
      .catch(() => undefined)
      // the saved picture choice lives in this browser only: applied after hydration so the
      // server's HTML (always the defaults) still matches
      .finally(() => live && setOpts((o) => ({ ...o, ...pickImageOptions() })));
    return () => {
      live = false;
    };
  }, []);
  const [savedId, setSavedId] = useState<string | null>(null);
  const savedStyle = saved.find((x) => x.id === savedId) ?? null;
  const [reference, setReference] = useState<File | null>(null);
  const [footage, setFootage] = useState<File[]>([]);
  const [pictures, setPictures] = useState<File[]>([]);
  const [pictureNote, setPictureNote] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<File[]>([]);
  const [overlayNote, setOverlayNote] = useState<string | null>(null);
  const addOverlays = (files: File[]) => {
    const usable = files.filter(isVideo);
    const room = MAX_USER_OVERLAYS - overlays.length;
    const notes: string[] = [];
    if (usable.length < files.length) notes.push("ใส่ได้เฉพาะไฟล์วิดีโอ MP4, MOV หรือ WebM");
    if (usable.length > room) notes.push(`ใส่คลิปเสริมได้สูงสุด ${MAX_USER_OVERLAYS} คลิป`);
    const next = usable.slice(0, Math.max(0, room));
    if (next.length) setOverlays((cur) => [...cur, ...next].slice(0, MAX_USER_OVERLAYS));
    setOverlayNote(notes.join(" · ") || null);
  };
  const addPictures = async (files: File[]) => {
    const usable = files.filter(isPlaceablePicture);
    const room = MAX_USER_PICTURES - pictures.length;
    const notes: string[] = [];
    if (usable.length < files.length) notes.push("ใส่ได้เฉพาะรูป JPG, PNG และ WebP");
    if (usable.length > room) notes.push(`ใส่ได้สูงสุด ${MAX_USER_PICTURES} รูป`);
    const ready: File[] = [];
    for (const f of usable.slice(0, Math.max(0, room))) {
      try {
        // scaled down here, in the browser: nothing larger ever leaves the device
        ready.push(await shrinkPicture(f));
      } catch (e) {
        notes.push((e as Error).message);
      }
    }
    if (ready.length) setPictures((cur) => [...cur, ...ready].slice(0, MAX_USER_PICTURES));
    setPictureNote(notes.join(" · ") || null);
  };
  const [brief, setBrief] = useState(initialBrief);
  const [hover, setHover] = useState<number | null>(null);
  const [nudge, setNudge] = useState<"reference" | "footage" | null>(null);
  const refUrl = useObjectUrl(reference);
  const footUrl = useObjectUrl(footage[0] ?? null);
  const refInput = useRef<HTMLInputElement>(null);
  const footInput = useRef<HTMLInputElement>(null);
  const briefId = useId();
  const briefRef = useRef<HTMLTextAreaElement>(null);

  const intake = (): Intake => ({
    ...opts,
    // OpenAI only when this server has a key for it
    imageProvider: opts.imageProvider === "openai" && imageReady && !imageReady.openai ? "gemini" : opts.imageProvider,
    mode,
    reference: mode === "reference" && !savedStyle ? reference : null,
    savedStyleId: mode === "reference" ? (savedStyle?.id ?? null) : null,
    footage,
    pictures: pictures.length ? pictures : undefined,
    overlays: overlays.length ? overlays : undefined,
    brief: brief.trim(),
  });
  const submit = () => {
    if (mode === "reference" && !reference && !savedStyle) return flag("reference");
    if (!footage.length) return flag("footage");
    // only pictures & overlay clips handed over here are analyzed and placed by Edity (that costs credits)
    handOver(pictures);
    handOverOverlays(overlays);
    onSubmit(intake());
  };
  const flag = (what: "reference" | "footage") => {
    setNudge(what);
    if (what === "reference") refInput.current?.click();
    if (what === "footage") footInput.current?.click();
    window.setTimeout(() => setNudge(null), 2400);
  };

  const showingSample = mode === "reference" && !reference && !savedStyle;
  const isProPlan = account?.plan === "pro";
  const proDiscountPct = isProPlan && cost?.proDiscountPct ? cost.proDiscountPct : 0;
  const estimateFor = (tier: AITier) => {
    if (!cost) return null;
    const base = cost.tiers ? (mode === "reference" ? cost.tiers[tier].clipWithReference : cost.tiers[tier].clip) : mode === "reference" ? cost.reference : cost.clip;
    return tier === "pro" && proDiscountPct > 0 ? Math.max(1, Math.round(base * (1 - proDiscountPct / 100))) : base;
  };
  const activeClipCost = estimateFor(opts.tier);
  const proClipCost = estimateFor("pro");
  const balancedClipCost = estimateFor("balanced");

  return (
    <div>
      <input
        ref={refInput}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        hidden
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []).find(isVideo);
          if (f) setReference(f);
          e.target.value = "";
        }}
      />
      <input
        ref={footInput}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        multiple
        hidden
        onChange={(e) => {
          const fs = Array.from(e.target.files ?? []).filter(isVideo);
          if (fs.length) setFootage((cur) => [...cur, ...fs].slice(0, 6));
          e.target.value = "";
        }}
      />

      <div role="tablist" aria-label="วิธีบอก Edity" className="inline-flex rounded-full border border-line bg-white p-1">
        {(
          [
            ["reference", "ตัดตามคลิปต้นแบบ"],
            ["brief", "Edity คิดและตัดคลิปให้"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              onModeChange?.(m);
            }}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors max-md:min-h-10",
              mode === m ? "bg-ink text-white" : "text-ink-2 hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <Steps
        items={
          mode === "reference"
            ? [
                { label: "ใส่คลิปต้นแบบ", done: !!reference || !!savedStyle },
                { label: "ใส่คลิปที่ต้องการตัดต่อ", done: footage.length > 0 },
                { label: "กดตัด", done: false },
              ]
            : [
                { label: "บอกหรือกดเลือกแนวคลิป", done: !!brief.trim() || opts.vibe !== null },
                { label: "ใส่คลิปที่ต้องการตัดต่อ", done: footage.length > 0 },
                { label: "กดให้ Edity ตัด", done: false },
              ]
        }
      />

      {mode === "reference" && saved.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-ink-2">สไตล์ที่ Edity จำไว้</span>
          {saved.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={savedId === x.id}
              onClick={() => setSavedId(savedId === x.id ? null : x.id)}
              className={cn(
                "rounded-full border px-3 py-1 font-medium transition-colors max-md:min-h-10",
                savedId === x.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-n-400",
              )}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      {/* ---------------- the desk row ---------------- */}
      <div
        className={cn(
          "mt-6 grid items-start gap-x-6 gap-y-6 md:justify-between",
          mode === "reference"
            ? // the smallest sizes add up to 692 px with the gaps: a 768 px page has 720 px for them
              "grid-cols-2 md:grid-cols-[minmax(130px,210px)_minmax(180px,250px)_minmax(130px,210px)_auto_minmax(130px,210px)]"
            : "grid-cols-2 md:grid-cols-[minmax(260px,1fr)_minmax(150px,210px)_auto_minmax(150px,210px)]",
        )}
      >
        {mode === "reference" ? (
          <>
            {/* 1. reference clip */}
            <DropPhone
              label={
                <span className="flex items-center gap-1.5">
                  <b className="font-semibold text-ink">คลิปต้นแบบ</b>
                  {showingSample && <SampleTag />}
                </span>
              }
              hint="คลิปตัวอย่างที่อยากให้ทำตาม"
              empty={!reference && !savedStyle}
              next={!reference && !savedStyle}
              nudge={nudge === "reference"}
              onPick={() => refInput.current?.click()}
              onDropFiles={(fs) => {
                const f = fs.find(isVideo);
                if (f) setReference(f);
              }}
              onClear={savedStyle ? () => setSavedId(null) : reference ? () => setReference(null) : undefined}
              cta="แตะเพื่อใส่คลิปต้นแบบ"
            >
              {savedStyle ? (
                <div className="flex h-full flex-col justify-end bg-ink p-4 text-white">
                  <span className="text-[12px] text-n-300">สไตล์ที่บันทึกไว้</span>
                  <span className="mt-1 text-lg font-semibold leading-snug">{savedStyle.name}</span>
                </div>
              ) : reference && refUrl ? (
                still ? (
                  <video key="still" src={`${refUrl}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  <video key="playing" src={refUrl} muted loop autoPlay playsInline className="h-full w-full object-cover" />
                )
              ) : (
                <>
                  {still ? (
                    // less motion asked for: the sample rests on its still frame
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/brand/tpl/full.jpg" alt="" className="h-full w-full object-cover opacity-[0.92]" />
                  ) : (
                    <video
                      src="/brand/tpl/full.mp4"
                      poster="/brand/tpl/full.jpg"
                      muted
                      loop
                      autoPlay
                      playsInline
                      aria-hidden
                      className="h-full w-full object-cover opacity-[0.92]"
                    />
                  )}
                  {hover !== null && SAMPLE_TRAITS[hover].region && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute rounded-[5px] outline-2 outline-offset-2 outline-lime transition-all duration-200"
                      style={{ ...SAMPLE_TRAITS[hover].region, outlineStyle: "solid", boxShadow: "0 0 0 9999px rgb(14 17 20 / 0.45)" }}
                    />
                  )}
                </>
              )}
            </DropPhone>

            {/* 2. what Edity reads */}
            <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto md:pt-3">
              <p className="mb-3 text-[13px] font-medium text-ink-2">
                {showingSample ? "Edity อ่านจากคลิปนี้ได้ว่า" : savedStyle ? "Edity จำไว้ว่าคุณตัดแบบนี้" : "Edity จะอ่านจากคลิปของคุณ"}
              </p>
              <ul className="flex gap-3 overflow-x-auto pb-2 pt-3 md:flex-col md:gap-4 md:overflow-visible md:pb-0">
                {showingSample
                  ? SAMPLE_TRAITS.map((t, i) => (
                      <Note
                        as="li"
                        key={t.text}
                        tone={t.tone}
                        tilt={t.tilt}
                        className={cn(
                          "w-[180px] shrink-0 cursor-default md:w-auto",
                          t.region && "transition-transform duration-200 hover:-translate-y-0.5",
                        )}
                        style={{ outline: hover === i ? "2px solid var(--lime)" : undefined, outlineOffset: 3 }}
                      >
                        <span onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="block">
                          {t.text}
                        </span>
                      </Note>
                    ))
                  : savedStyle
                    ? savedStyle.notes.slice(0, 5).map((t, i) => (
                        <Note as="li" key={t} tone={i % 2 ? "lime" : "sky"} tilt={i % 2 ? 1.1 : -1.2} stick delay={i * 90} className="w-[180px] shrink-0 md:w-auto">
                          {t}
                        </Note>
                      ))
                    : WILL_READ.map((t, i) => (
                      <Note as="li" key={t} tone="white" tilt={i % 2 ? 1 : -1} tape={false} stick delay={i * 90} className="w-[180px] shrink-0 text-ink-2 md:w-auto">
                        {t}
                      </Note>
                    ))}
              </ul>
            </div>
          </>
        ) : (
          <div className="col-span-2 md:col-span-1">
            <label htmlFor={briefId} className="mb-3 block text-[13px] font-medium text-ink-2">
              บอก Edity ว่าอยากได้คลิปแบบไหน <span className="font-normal text-muted">(ไม่พิมพ์ก็ได้ กดเลือกด้านล่าง)</span>
            </label>
            <Note tone="lime" tilt={-0.6} className="!p-0">
              <textarea
                ref={briefRef}
                id={briefId}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                rows={5}
                placeholder={"เช่น ตัดรีวิวน้ำหอมให้วัยรุ่น เน้นว่ากลิ่นติดทน\nใส่ราคา 290 บาท ปิดท้ายชวนกดตะกร้า"}
                className="block w-full resize-none bg-transparent px-4 pb-3 pt-5 font-hand text-[17px] leading-relaxed text-note-ink outline-none placeholder:text-note-ink/55"
              />
            </Note>
            <p className="mt-4 text-[12px] font-medium text-ink-2">ตัวอย่างที่กดใช้ได้เลย</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setBrief(ex);
                    briefRef.current?.focus();
                  }}
                  aria-pressed={brief === ex}
                  className={cn(
                    "rounded-[10px] border px-2.5 py-1.5 text-left text-[13px] leading-snug transition-colors max-md:min-h-10",
                    brief === ex ? "border-lime-deep bg-lime-tint text-ink" : "border-line bg-white text-ink-2 hover:border-n-400 hover:text-ink",
                  )}
                >
                  {ex}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[12px] font-medium text-ink-2">แนวคลิป</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="แนวคลิป">
              {VIBES.map((v) => (
                <button
                  key={v.label}
                  type="button"
                  role="radio"
                  aria-checked={opts.vibe === v.id}
                  title={v.id ? STYLE_PRESETS[v.id] : "Edity เลือกแนวจากคำสั่งและเนื้อหาคลิป"}
                  onClick={() => set(v.id === "lemon8-minimal" ? { vibe: v.id, platform: "lemon8" } : { vibe: v.id })}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[13px] font-medium transition-colors max-md:min-h-10",
                    opts.vibe === v.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-n-400",
                  )}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 3. new footage */}
        <DropPhone
          label={
            <span className="flex items-center gap-1.5">
              <b className="font-semibold text-ink">คลิปที่ต้องการตัดต่อ</b>
              {showingSample && !footage.length && <SampleTag />}
            </span>
          }
          cta={showingSample ? "แตะเพื่อใส่คลิปของคุณ" : undefined}
          hint={footage.length > 1 ? `${footage.length} คลิป เรียงตามลำดับ` : "คลิปเดียวหรือหลายคลิปก็ได้"}
          empty={!footage.length}
          next={!footage.length && (mode === "brief" || !!reference || !!savedStyle)}
          nudge={nudge === "footage"}
          onPick={() => footInput.current?.click()}
          onDropFiles={(fs) => setFootage((cur) => [...cur, ...fs.filter(isVideo)].slice(0, 6))}
          onClear={footage.length ? () => setFootage([]) : undefined}
          more={footage.length > 0 && footage.length < 6 ? () => footInput.current?.click() : undefined}
        >
          {footUrl ? (
            <video src={`${footUrl}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
          ) : showingSample ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/brand/home/before.jpg" alt="" className="h-full w-full object-cover opacity-90" />
          ) : (
            <div className="grid h-full place-items-center bg-n-50 text-center">
              <span className="flex flex-col items-center gap-2 px-4 text-[13px] text-ink-2">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-ink text-white shadow-object">
                  <Upload size={19} />
                </span>
                <b className="font-semibold text-ink">แตะเพื่อใส่คลิป</b>
                หรือลากไฟล์มาวางตรงนี้
              </span>
            </div>
          )}
        </DropPhone>

        <div className="hidden self-center pb-10 md:block" aria-hidden>
          <ArrowRight className="text-n-400" size={26} strokeWidth={1.6} />
        </div>

        {/* 4. result (preview of the promise) */}
        <div className="hidden md:block">
          <Phone
            dim
            label={
              <span className="flex items-center gap-1.5">
                <b className="font-semibold text-ink">คลิปที่ได้</b>
                {showingSample && !footage.length && <SampleTag />}
              </span>
            }
          >
            {showingSample && !footage.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/home/after.jpg" alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full place-items-center bg-n-900 text-n-400">
                <Film size={26} strokeWidth={1.4} />
              </div>
            )}
          </Phone>
          <p className="mt-1 px-0.5 text-[12px] leading-snug text-muted">เปิดแก้ต่อใน Editor ได้ทุกชิ้น</p>
        </div>

        {/* 4 (phones). the result, smaller, under the two phones */}
        <div className="col-span-2 flex items-center gap-4 rounded-[16px] border border-line-2 bg-n-50 p-3 md:hidden">
          <div className="aspect-[9/16] w-[72px] shrink-0 overflow-hidden rounded-[12px] bg-n-900 ring-1 ring-ink/15">
            {showingSample && !footage.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/home/after.jpg" alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full place-items-center text-n-400">
                <Film size={20} strokeWidth={1.4} />
              </div>
            )}
          </div>
          <p className="min-w-0 text-[14px] leading-snug">
            <span className="flex items-center gap-1.5 font-semibold">
              คลิปที่ได้ {showingSample && !footage.length && <SampleTag />}
            </span>
            <span className="mt-0.5 block text-[13px] text-ink-2">ตัดตามสไตล์ข้างบน แล้วเปิดแก้ต่อใน Editor ได้ทุกชิ้น</span>
          </p>
        </div>
      </div>

      {/* ---------------- options ---------------- */}
      <div className="mt-7 border-t border-line-2 pt-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Segmented<AITier>
            label="โหมดตัดต่อ"
            value={opts.tier}
            onChange={(tier) => set({ tier })}
            options={[
              {
                v: "pro",
                label: proClipCost ? `ละเอียดระดับโปร (~${proClipCost})` : "ละเอียดระดับโปร",
                title: "ดูคลิปและตรวจงานละเอียดทุกขั้น เหมาะกับงานลูกค้าและคลิปสำคัญ",
              },
              {
                v: "balanced",
                label: balancedClipCost ? `สมดุล (~${balancedClipCost})` : "สมดุล",
                title: "ตัดไวและประหยัดเครดิตลงราว 30% โดยยังวางแผนตัดต่อระดับโปรครบถ้วน",
              },
            ]}
          />
          <Segmented<Platform>
            label="ลงที่"
            value={opts.platform}
            onChange={(platform) => set({ platform })}
            options={[
              { v: "tiktok", label: "TikTok / Reels" },
              { v: "lemon8", label: "Lemon8" },
            ]}
          />
          <Segmented<number> label="ความยาว" value={opts.length} onChange={(length) => set({ length })} options={LENGTHS} />
          <ImageSwitch opts={opts} set={set} ready={imageReady} />
        </div>
        <PictureTray
          pictures={pictures}
          note={pictureNote}
          cost={cost?.pictures}
          onAdd={addPictures}
          onRemove={(f) => {
            setPictures((cur) => cur.filter((x) => x !== f));
            setPictureNote(null);
          }}
        />
        <OverlayTray
          overlays={overlays}
          note={overlayNote}
          cost={cost?.overlays}
          onAdd={addOverlays}
          onRemove={(f) => {
            setOverlays((cur) => cur.filter((x) => x !== f));
            setOverlayNote(null);
          }}
        />
      </div>

      {/* ---------------- brief + go ---------------- */}
      <div className={cn("mt-6 flex flex-col gap-3 sm:flex-row sm:items-center", compact ? "" : "max-w-[920px]")}>
        {mode === "reference" && (
          <input
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
            }}
            aria-label="อยากบอกอะไรเพิ่ม"
            placeholder="บอกเพิ่มได้ เช่น ขอสั้นลงเหลือ 30 วิ"
            className="h-12 w-full min-w-0 shrink-0 rounded-full sm:w-auto sm:flex-1 sm:shrink border border-line bg-white px-5 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-sky-deep"
          />
        )}
        <Button size="lg" onClick={submit} disabled={submitting} className="h-12 shrink-0">
          {mode === "reference" ? "ตัดตามคลิปต้นแบบ" : "ให้ Edity ตัดให้"}
          <ArrowRight size={18} />
        </Button>
        {onManual && (
          <Button size="lg" variant="line" onClick={() => onManual(intake())} className="h-12 shrink-0" title="เปิด Editor แล้วตัดต่อด้วยตัวเอง">
            <PencilLine size={17} />
            ตัดต่อเองใน Editor
          </Button>
        )}
      </div>
      {nudge && (
        <p role="status" className="mt-2 text-sm text-bad">
          {nudge === "reference" ? "ใส่คลิปต้นแบบก่อน 1 คลิป แตะที่จอแรกได้เลย" : "ใส่คลิปที่ต้องการตัดต่อก่อน แตะที่จอได้เลย"}
        </p>
      )}
      {mode === "reference" && (brief.trim() || pictures.length > 0 || overlays.length > 0) && (
        <p className="mt-2 text-[13px] text-ink-2">
          {overlays.length > 0 || pictures.length > 0
            ? "Edity จะวิเคราะห์ไฟล์ที่แนบมา แล้วถามก่อนตัดว่าจะให้วางแบบไหนและช่วงไหนของคลิป"
            : "มีคำสั่งเพิ่ม Edity จะถามกลับ 2–3 ข้อก่อนตัด เพื่อให้ตรงกับที่คุณต้องการ"}
        </p>
      )}
      {mode === "brief" && <p className="mt-2 text-[13px] text-ink-2">ก่อนตัด Edity จะถามสั้น ๆ เช่น ระดับความกระชับ รูปแบบซับ เสียงเอฟเฟกต์ และตำแหน่งไฟล์แนบ กดเลือกหรือพิมพ์เองได้เลย</p>}
      {signedOut ? (
        <p className="mt-2 text-[13px] text-ink-2">ให้ AI ตัดต้องเข้าสู่ระบบก่อน{cost ? ` สมัครใหม่ได้ ${cost.bonus} เครดิตฟรี` : ""} กดตัดได้เลย คลิปที่เลือกไว้จะยังอยู่</p>
      ) : account?.status === "trial" ? (
        <p className="mt-2 text-[13px] text-ink-2">บัญชีทดลองใช้: ให้ AI ตัดได้โดยไม่หักเครดิต</p>
      ) : account && cost && activeClipCost !== null ? (
        <p className="mt-2 text-[13px] text-ink-2">
          ใช้ราว {activeClipCost} เครดิตต่อคลิป (
          {opts.tier === "pro"
            ? proDiscountPct > 0
              ? `โหมดละเอียดระดับโปร · ส่วนลดสมาชิก Pro ${proDiscountPct}%`
              : "โหมดละเอียดระดับโปร"
            : "โหมดสมดุล · ประหยัดกว่าและไวขึ้น"}
          )
          {pictures.length > 0 && cost.pictures ? ` บวกราว ${pictureCredits(cost.pictures, pictures.length)} เครดิตสำหรับรูป ${pictures.length} รูป` : ""}
          {overlays.length > 0 && cost.overlays ? ` บวกราว ${pictureCredits(cost.overlays, overlays.length)} เครดิตสำหรับคลิปรอง ${overlays.length} คลิป` : ""} คุณมี{" "}
          {account.credits.toLocaleString("th-TH")} เครดิต ขั้นตอนที่ไม่สำเร็จไม่คิดเครดิต
        </p>
      ) : null}
    </div>
  );
}

/** the three things to do, ticking off as they happen */
function Steps({ items }: { items: { label: string; done: boolean }[] }) {
  const current = items.findIndex((x) => !x.done);
  return (
    <ol className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2 text-[13px]" aria-label="ขั้นตอน">
      {items.map((x, i) => (
        <li key={x.label} className="flex items-center gap-2">
          <span
            className={cn(
              "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold tabular-nums transition-colors",
              x.done ? "bg-lime text-lime-ink" : i === current ? "bg-ink text-white" : "bg-n-100 text-ink-2",
            )}
          >
            {x.done ? <Check size={13} strokeWidth={3} /> : i + 1}
          </span>
          <span className={cn(i === current ? "font-semibold text-ink" : "text-ink-2")}>{x.label}</span>
          {i < items.length - 1 && <span aria-hidden className="mx-1 h-px w-5 bg-n-300" />}
        </li>
      ))}
    </ol>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { v: T; label: string; disabled?: boolean; title?: string }[];
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[13px] text-ink-2">{label}</span>
      <div className="flex rounded-full border border-line bg-white p-0.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.v)}
            className={cn(
              "rounded-full px-3 py-1 text-[13px] transition-colors disabled:cursor-not-allowed disabled:text-n-400 max-md:min-h-10",
              value === o.v ? "bg-n-100 font-semibold text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** AI-drawn pictures: off by default (each picture costs); free pictures are always allowed */
function ImageSwitch({ opts, set, ready }: { opts: DeskOptions; set: (p: Partial<DeskOptions>) => void; ready: { gemini: boolean; openai: boolean } | null }) {
  const id = useId();
  const none = ready !== null && !ready.gemini && !ready.openai;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] sm:min-h-0">
        <span className="relative inline-flex">
          <input
            id={id}
            type="checkbox"
            role="switch"
            checked={opts.aiImages}
            disabled={none}
            onChange={(e) => set({ aiImages: e.target.checked, imageProvider: opts.imageProvider === "openai" && ready && !ready.openai ? "gemini" : opts.imageProvider })}
            className="peer sr-only"
          />
          <span className="h-6 w-10 rounded-full bg-n-300 transition-colors peer-checked:bg-sky-deep peer-focus-visible:shadow-[0_0_0_5px_var(--lime)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:opacity-40" />
          <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-object transition-transform peer-checked:translate-x-4" />
        </span>
        <span className="font-medium text-ink">ให้ AI วาดภาพประกอบได้</span>
      </label>
      {opts.aiImages && (
        <Segmented<"gemini" | "openai">
          label="ใช้"
          value={opts.imageProvider}
          onChange={(imageProvider) => set({ imageProvider })}
          options={[
            { v: "gemini", label: "Gemini", disabled: ready !== null && !ready.gemini, title: "Google Gemini" },
            { v: "openai", label: "OpenAI", disabled: ready !== null && !ready.openai, title: ready?.openai ? "OpenAI GPT Image" : "ยังไม่ได้ตั้งค่า OpenAI บนเซิร์ฟเวอร์" },
          ]}
        />
      )}
      <span className="basis-full text-[12px] leading-snug text-muted">
        {opts.aiImages
          ? `ภาพที่ AI วาดใช้โควตา AI เพิ่มทุกภาพ${ready && !ready.openai ? " · OpenAI ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์" : ""}`
          : "ปิดไว้ ถ้าคลิปต้องมีภาพประกอบ Edity จะหาจากคลังภาพที่ใช้ได้ฟรีแทน"}
      </span>
    </div>
  );
}

/**
 * The user's own pictures for Edity to place in the clip. An optional extra: it sits with the
 * options, not in the steps. Pictures are scaled down in the browser before they go anywhere.
 */
function PictureTray({ pictures, note, cost, onAdd, onRemove }: { pictures: File[]; note: string | null; cost?: PictureCost; onAdd: (files: File[]) => void; onRemove: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const full = pictures.length >= MAX_USER_PICTURES;
  return (
    <div
      className={cn("relative mt-4 rounded-[14px] outline-2 outline-offset-4 transition-[outline-color] duration-150", over ? "outline-sky-deep" : "outline-transparent")}
      style={{ outlineStyle: "solid" }}
      onDragOver={(e) => {
        if (!Array.from(e.dataTransfer.types).includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onAdd(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        ref={input}
        type="file"
        accept={PICTURE_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          onAdd(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <span className="text-[13px] text-ink-2">รูปของคุณ</span>
        <span className="text-[12px] text-muted">ไม่บังคับ</span>
        <InfoDot label="เครดิตที่ใช้เมื่อให้ Edity วางรูป">
          ให้ Edity อ่านและวางรูปให้ ใช้เครดิตมากกว่าตัดคลิปอย่างเดียว
          {cost ? ` เพิ่มราว ${pictureCredits(cost, 1)} เครดิตเมื่อใส่ 1 รูป และราว ${pictureCredits(cost, cost.max)} เครดิตเมื่อใส่ครบ ${cost.max} รูป` : ""}
          <span className="mt-1.5 block text-ink-2">ถ้าอยากประหยัด ตัดคลิปก่อน แล้วเพิ่มรูปเองใน Editor ได้โดยไม่ใช้เครดิต</span>
        </InfoDot>
        {pictures.length > 0 && (
          <ul className="flex flex-wrap items-center gap-3 pl-1" aria-label="รูปที่ใส่ไว้">
            {pictures.map((f) => (
              <PictureThumb key={`${f.name}-${f.size}-${f.lastModified}`} file={f} onRemove={() => onRemove(f)} />
            ))}
          </ul>
        )}
        {!full && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-n-400 bg-white px-3 text-[13px] font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink md:h-8"
          >
            <ImagePlus size={15} strokeWidth={1.8} aria-hidden />
            {pictures.length ? "เพิ่มรูป" : "ใส่รูป"}
          </button>
        )}
        {pictures.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {pictures.length}/{MAX_USER_PICTURES}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-[12px] leading-snug text-muted">
        {pictures.length
          ? `Edity จะอ่านรูปแล้ววางลงในคลิปตรงช่วงที่พูดถึง${cost ? ` ใช้เครดิตเพิ่มราว ${pictureCredits(cost, pictures.length)} เครดิต` : ""}`
          : `รูปสินค้า รีวิว หรือป้ายโปร สูงสุด ${MAX_USER_PICTURES} รูป Edity จะวางลงในคลิปตรงช่วงที่พูดถึง`}
      </p>
      {note && (
        <p role="status" className="mt-1 text-[12px] leading-snug text-bad">
          {note}
        </p>
      )}
    </div>
  );
}

function PictureThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const url = useObjectUrl(file);
  return (
    <li className="relative h-11 w-11" title={file.name}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="h-full w-full rounded-[10px] object-cover ring-1 ring-ink/20" />}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`เอารูป ${file.name} ออก`}
        // the dot is small, the place to tap is 40 px
        className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-ink text-white before:absolute before:-inset-2.5 before:content-[''] hover:bg-n-700"
      >
        <X size={11} strokeWidth={2.6} aria-hidden />
      </button>
    </li>
  );
}

/**
 * Secondary overlay video clips (B-roll / PiP) for Edity to analyze and layer over or splice into the main clip.
 */
function OverlayTray({ overlays, note, cost, onAdd, onRemove }: { overlays: File[]; note: string | null; cost?: PictureCost; onAdd: (files: File[]) => void; onRemove: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const full = overlays.length >= MAX_USER_OVERLAYS;
  return (
    <div
      className={cn("relative mt-4 rounded-[14px] outline-2 outline-offset-4 transition-[outline-color] duration-150", over ? "outline-sky-deep" : "outline-transparent")}
      style={{ outlineStyle: "solid" }}
      onDragOver={(e) => {
        if (!Array.from(e.dataTransfer.types).includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onAdd(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        ref={input}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        multiple
        hidden
        onChange={(e) => {
          onAdd(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <span className="text-[13px] text-ink-2">คลิปฟุตเทจรอง (B-roll / ซ้อนจอ)</span>
        <span className="text-[12px] text-muted">ไม่บังคับ</span>
        <InfoDot label="เครดิตที่ใช้เมื่อให้ Edity วิเคราะห์และวางคลิปฟุตเทจรอง">
          การวิเคราะห์และวางคลิปฟุตเทจรองใช้เครดิตมากกว่าตัดคลิปหลักอย่างเดียว เพราะ AI ต้องดูเนื้อหาในคลิปรองเพื่อจับจังหวะให้ตรงคำพูด
          {cost ? ` เพิ่มราว ${pictureCredits(cost, 1)} เครดิตสำหรับ 1 คลิป และราว ${pictureCredits(cost, cost.max)} เครดิตเมื่อใส่ครบ ${cost.max} คลิป` : ""}
          <span className="mt-1.5 block text-ink-2">ถ้าอยากประหยัดเครดิต ตัดคลิปหลักก่อนแล้วค่อยลากคลิปรองวางใน Editor เองได้ฟรี</span>
        </InfoDot>
        {overlays.length > 0 && (
          <ul className="flex flex-wrap items-center gap-3 pl-1" aria-label="คลิปรองที่ใส่ไว้">
            {overlays.map((f) => (
              <OverlayThumb key={`${f.name}-${f.size}-${f.lastModified}`} file={f} onRemove={() => onRemove(f)} />
            ))}
          </ul>
        )}
        {!full && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-n-400 bg-white px-3 text-[13px] font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink md:h-8"
          >
            <Layers size={15} strokeWidth={1.8} aria-hidden />
            {overlays.length ? "เพิ่มคลิปรอง" : "ใส่คลิปรอง"}
          </button>
        )}
        {overlays.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {overlays.length}/{MAX_USER_OVERLAYS}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-[12px] leading-snug text-muted">
        {overlays.length
          ? `Edity จะดูคลิปรองแล้วถามว่าจะวางซ้อนในเฟรมเดียวกัน (PiP) หรือสลับเต็มจอช่วงไหน · ใช้เครดิตเพิ่มขึ้น${cost ? `ราว ${pictureCredits(cost, overlays.length)} เครดิต` : ""}`
          : `คลิปสาธิต คลิปสินค้า หรือ B-roll สูงสุด ${MAX_USER_OVERLAYS} คลิป สำหรับวางซ้อนในเฟรมเดียวกันหรือสลับเต็มจอ (ใช้เครดิตเพิ่มจากคลิปหลัก)`}
      </p>
      {note && (
        <p role="status" className="mt-1 text-[12px] leading-snug text-bad">
          {note}
        </p>
      )}
    </div>
  );
}

function OverlayThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const url = useObjectUrl(file);
  return (
    <li className="relative h-11 w-16" title={file.name}>
      {url && <video src={`${url}#t=0.3`} muted playsInline preload="metadata" className="h-full w-full rounded-[10px] bg-n-900 object-cover ring-1 ring-ink/20" />}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`เอาคลิปรอง ${file.name} ออก`}
        className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-ink text-white before:absolute before:-inset-2.5 before:content-[''] hover:bg-n-700"
      >
        <X size={11} strokeWidth={2.6} aria-hidden />
      </button>
    </li>
  );
}

/**
 * A small round "i" with a note. The note shows on hover, on keyboard focus and on tap; a second
 * tap or Escape puts it away. The dot is a real button, so it is reachable and announced.
 * Place it inside a `relative` box: the note opens under that box, as wide as the box allows.
 */
function InfoDot({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [s, setS] = useState({ hover: false, focus: false, pinned: false, dismissed: false });
  const show = !s.dismissed && (s.hover || s.focus || s.pinned);
  const wasShown = useRef(false);
  return (
    <span onMouseEnter={() => setS((v) => ({ ...v, hover: true }))} onMouseLeave={() => setS((v) => ({ ...v, hover: false, dismissed: false }))}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={show}
        aria-describedby={show ? id : undefined}
        onPointerDown={() => (wasShown.current = show)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setS((v) => ({ ...v, pinned: false, dismissed: true }));
          if (e.key === "Enter" || e.key === " ") wasShown.current = s.pinned && show;
        }}
        onClick={() => setS((v) => (wasShown.current ? { ...v, pinned: false, dismissed: true } : { ...v, pinned: true, dismissed: false }))}
        onFocus={() => setS((v) => ({ ...v, focus: true }))}
        onBlur={() => setS((v) => ({ ...v, focus: false, pinned: false, dismissed: false }))}
        className="-mx-1.5 grid h-10 w-10 place-items-center rounded-full md:mx-0 md:h-7 md:w-7"
      >
        <span aria-hidden className={cn("grid h-[18px] w-[18px] place-items-center rounded-full border text-[11px] font-semibold leading-none transition-colors", show ? "border-ink bg-ink text-white" : "border-n-400 text-ink-2")}>
          i
        </span>
      </button>
      {/* the padding above keeps the pointer inside on its way from the dot to the note */}
      <span id={id} role="tooltip" hidden={!show} className="absolute left-0 top-8 z-30 w-[min(340px,100%)] pt-2 md:top-7">
        <span className="block rounded-[12px] border border-line bg-white p-3 text-[13px] leading-relaxed text-ink shadow-object">{children}</span>
      </span>
    </span>
  );
}

const pickImageOptions = () => {
  const o = loadImageOptions();
  return { aiImages: o.aiImages, imageProvider: o.provider };
};

function DropPhone({
  children,
  label,
  hint,
  empty,
  next,
  nudge,
  onPick,
  onDropFiles,
  onClear,
  more,
  cta,
}: {
  cta?: string;
  children: ReactNode;
  label: ReactNode;
  hint: string;
  empty: boolean;
  /** this is the next thing to tap: a soft ring breathes around it */
  next?: boolean;
  nudge?: boolean;
  onPick: () => void;
  onDropFiles: (files: File[]) => void;
  onClear?: () => void;
  more?: () => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div>
      <div
        className={cn(
          "group relative rounded-[20px] transition-[outline-color] duration-150",
          over || nudge ? "outline-2 outline-offset-4" : "outline-0",
          over ? "outline-sky-deep" : nudge ? "outline-bad" : "outline-transparent",
        )}
        style={{ outlineStyle: "solid" }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onDropFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <Phone className={cn("rounded-[18px]", next && "attn")}>
          {children}
          <button
            type="button"
            onClick={onPick}
            aria-label={empty ? `เลือกไฟล์: ${typeof label === "string" ? label : hint}` : "เปลี่ยนไฟล์"}
            className="absolute inset-0 z-10 flex items-end justify-center bg-transparent pb-3 focus-visible:outline-offset-[-4px]"
          >
            {!empty && (
              <span className="rounded-full bg-white/90 px-3 py-1 text-[12px] font-medium text-ink opacity-0 shadow-object transition-opacity group-hover:opacity-100">
                เปลี่ยนคลิป
              </span>
            )}
            {empty && cta && (
              <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3 py-2 text-[12px] font-semibold text-white shadow-object transition-transform group-hover:-translate-y-0.5 sm:px-3.5 sm:text-[13px] md:max-lg:px-2.5 md:max-lg:text-[11.5px]">
                {/* the narrow phones of a tablet-wide desk have no room for the icon */}
                <Upload size={14} className="hidden shrink-0 sm:max-md:block lg:block" />
                {cta}
              </span>
            )}
          </button>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="เอาออก"
              // 32 px to look at, 40 px to tap
              className="absolute right-2 top-2 z-20 grid h-8 w-8 place-items-center rounded-full bg-ink/70 text-white before:absolute before:-inset-1 before:content-[''] hover:bg-ink"
            >
              <X size={15} />
            </button>
          )}
          {more && (
            <button
              type="button"
              onClick={more}
              className="absolute left-2 top-2 z-20 flex h-8 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[12px] font-medium text-ink before:absolute before:-inset-1 before:content-[''] hover:bg-white"
            >
              <Plus size={13} /> เพิ่ม
            </button>
          )}
        </Phone>
      </div>
      <p className="mt-2 px-0.5 text-[13px] leading-tight">{label}</p>
      <p className="mt-0.5 px-0.5 text-[12px] leading-tight text-muted">{hint}</p>
    </div>
  );
}

function useObjectUrl(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}
