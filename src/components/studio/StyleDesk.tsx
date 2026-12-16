"use client";

/**
 * The studio's first stage: the clips on one card (reference clip and footage, or a note and footage),
 * how to cut them on the next, and what it will cost beside them with the button that starts it.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Upload, X } from "lucide-react";
import { cn } from "@/lib/util/format";
import {
  DEFAULT_OPTIONS,
  PICTURE_ACCEPT,
  handOver,
  handOverOverlays,
  isPlaceablePicture,
  isVideo,
  setAssetPrompt,
  shrinkPicture,
  type DeskMode,
  type DeskOptions,
  type Intake,
  type Platform,
  type StagedPicture,
} from "@/lib/studio/intake";
import { MAX_USER_OVERLAYS, MAX_USER_PICTURES, STYLE_PRESETS, type AITier, type StylePreset } from "@/lib/ai/contracts";
import type { TierTypicalCredits } from "@/lib/api/types";
import { aiStatus } from "@/lib/api/ai";
import { useSession } from "@/lib/api/session";
import { Button } from "@/components/ui/Button";
import { Card, IconTile, Pair, Tag } from "@/components/ui/Card";
import type { DuoName } from "@/components/ui/Duo";
import { Dash, SampleTag } from "@/components/ui/Marks";
import { Note } from "@/components/ui/Note";
import { PageHead } from "@/components/ui/PageHead";
import { chipClass, Options, Segmented } from "@/components/ui/Pick";
import { SaveBar } from "@/components/ui/SaveBar";
import { Star } from "@/components/ui/Star";
import { areaClass, Chips, Field, inputClass } from "@/components/workspace/form";
import { useReducedMotion } from "@/components/mascot/motion";
import { AssetPromptModal, type PromptModalItem } from "./AssetPromptModal";
import { AIImageStudioModal } from "./AIImageStudioModal";

const MAX_CLIPS = 6;

interface AttachedAsset {
  id: string;
  file: File;
  prompt: string;
}

const makeAttachId = () => `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/** what the user's own pictures add to an edit, in credits: base + each × pictures (GET /v1/ai/status) */
type PictureCost = { base: number; each: number; max: number };
const pictureCredits = (c: PictureCost, n: number) => Math.max(1, Math.round(c.base + c.each * n));

/** what Edity read from the sample reference (illustrative, labelled ตัวอย่าง); `region` is where it shows on the picture */
const SAMPLE_TRAITS: { text: string; region?: { top: string; left: string; width: string; height: string } }[] = [
  { text: "เฮดไลน์ขาวบนสุด ตัวเลขสำคัญเป็นสีเหลือง", region: { top: "10.5%", left: "18%", width: "64%", height: "7%" } },
  { text: "ซับคำสั้น ๆ ขาวขอบดำ วางกลางค่อนล่าง", region: { top: "69.5%", left: "36%", width: "28%", height: "7%" } },
  { text: "โลโก้เล็กมุมขวาบนตลอดคลิป", region: { top: "3.5%", left: "70%", width: "27%", height: "5.5%" } },
  { text: "ตัดเงียบทิ้งหมด ช็อตละราว 2 วิ" },
];

const WILL_READ = ["เฮดไลน์และซับวางตรงไหน", "ฟอนต์ สี และตัวหนังสือขยับยังไง", "จังหวะตัด ช็อตยาวแค่ไหน", "ภาพประกอบ เพลง เสียงป๊อป"];

/** tap one instead of typing */
const EXAMPLES = [
  "ตัดรีวิวเครื่องสำอางสไตล์ KOL มือโปร ขึ้นการ์ดชื่อรุ่นด้านบนและโน้ตสั้นไร้กล่องด้านล่าง",
  "ตัดคลิปบิวตี้/น้ำหอมแบบมินิมอลคลีน แค่ชื่อแบรนด์และรุ่น ไม่ต้องใส่เพลง",
  "ตัดคลิปลิสต์ 5 ของใช้แล้วชอบ ขึ้นรายการรันข้อสะสม 1, 2, 3 ด้านล่าง",
  "ทำคลิปขายของ TikTok Shop ใส่ราคา 290 บาท ปิดท้ายชวนกดตะกร้า",
];

const VIBES: { id: StylePreset | null; label: string }[] = [
  { id: null, label: "ให้ Edity เลือกเอง" },
  { id: "kol-review", label: "รีวิว KOL มือโปร" },
  { id: "beauty-glam", label: "บิวตี้คลีน Editorial" },
  { id: "teen-fast", label: "วัยรุ่นจังหวะสนุก" },
  { id: "tiktok-shop", label: "ขายของ TikTok Shop" },
  { id: "honest-review", label: "รีวิวจริงใจ / ลิสต์ข้อ" },
  { id: "lemon8-minimal", label: "Lemon8 มินิมอล" },
];

const WAYS: Record<DeskMode, string> = { reference: "ตัดตามคลิปต้นแบบ", brief: "Edity คิดและตัดคลิปให้" };
const TIERS: Record<AITier, string> = { pro: "ละเอียดระดับโปร", balanced: "สมดุล" };
const PLATFORMS: readonly (readonly [Platform, string])[] = [
  ["tiktok", "TikTok / Reels"],
  ["lemon8", "Lemon8"],
];
const LENGTHS = [
  ["0", "อัตโนมัติ"],
  ["15", "15 วิ"],
  ["30", "30 วิ"],
  ["60", "60 วิ"],
] as const;

export interface SavedStyleChip {
  id: string;
  name: string;
  notes: string[];
}

export function StyleDesk({
  onSubmit,
  onManual,
  initialMode = "reference",
  submitting,
  saved = [],
  initialBrief = "",
  initialPictures,
  initialFootage,
  notice,
  memory,
}: {
  onSubmit: (i: Intake) => void;
  /** "edit it myself": open the editor (with the chosen clips, if any) */
  onManual?: (i: Intake) => void;
  initialMode?: DeskMode;
  submitting?: boolean;
  /** styles the signed-in user saved before */
  saved?: SavedStyleChip[];
  /** text brought from another page (a script, a client's brief) */
  initialBrief?: string;
  /** pictures handed off from the standalone AI Image Studio (/images) */
  initialPictures?: StagedPicture[];
  /** clips already chosen on the home page */
  initialFootage?: File[];
  /** said above the clips: whose brief came along */
  notice?: ReactNode;
  /** the account's memory: the last line of the options */
  memory?: ReactNode;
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
  useEffect(() => {
    let live = true;
    aiStatus()
      .then((s) => {
        if (!live) return;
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
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const [savedId, setSavedId] = useState<string | null>(null);
  const savedStyle = saved.find((x) => x.id === savedId) ?? null;
  const [reference, setReference] = useState<File | null>(null);
  const [footage, setFootage] = useState<File[]>(() => (initialFootage ?? []).slice(0, MAX_CLIPS));
  const [pictures, setPictures] = useState<AttachedAsset[]>(() =>
    (initialPictures ?? []).slice(0, MAX_USER_PICTURES).map((p) => ({
      id: makeAttachId(),
      file: p.file,
      prompt: p.prompt ?? "",
    })),
  );
  const [pictureNote, setPictureNote] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<AttachedAsset[]>([]);
  const [overlayNote, setOverlayNote] = useState<string | null>(null);
  const [promptModal, setPromptModal] = useState<{ items: PromptModalItem[]; editing: boolean } | null>(null);
  const [imageStudioOpen, setImageStudioOpen] = useState(false);

  const addOverlays = (files: File[]) => {
    const usable = files.filter(isVideo);
    const room = MAX_USER_OVERLAYS - overlays.length;
    const notes: string[] = [];
    if (usable.length < files.length) notes.push("ใส่ได้เฉพาะไฟล์วิดีโอ MP4, MOV หรือ WebM");
    if (usable.length > room) notes.push(`ใส่คลิปเสริมได้สูงสุด ${MAX_USER_OVERLAYS} คลิป`);
    const next = usable.slice(0, Math.max(0, room));
    if (next.length) {
      const added: AttachedAsset[] = next.map((file) => ({ id: makeAttachId(), file, prompt: "" }));
      setOverlays((cur) => [...cur, ...added].slice(0, MAX_USER_OVERLAYS));
      setPromptModal({
        items: added.map((a) => ({ id: a.id, file: a.file, kind: "overlay", initialPrompt: "" })),
        editing: false,
      });
    }
    setOverlayNote(notes.join(" ") || null);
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
    if (ready.length) {
      const added: AttachedAsset[] = ready.map((file) => ({ id: makeAttachId(), file, prompt: "" }));
      setPictures((cur) => [...cur, ...added].slice(0, MAX_USER_PICTURES));
      setPromptModal({
        items: added.map((a) => ({ id: a.id, file: a.file, kind: "picture", initialPrompt: "" })),
        editing: false,
      });
    }
    setPictureNote(notes.join(" ") || null);
  };
  const attachGeneratedPicture = (file: File) => {
    if (pictures.length >= MAX_USER_PICTURES) {
      setPictureNote(`ใส่ได้สูงสุด ${MAX_USER_PICTURES} รูป`);
      setImageStudioOpen(false);
      return;
    }
    const added: AttachedAsset = { id: makeAttachId(), file, prompt: "" };
    setPictures((cur) => [...cur, added].slice(0, MAX_USER_PICTURES));
    setPictureNote(null);
    setImageStudioOpen(false);
    setPromptModal({
      items: [{ id: added.id, file: added.file, kind: "picture", initialPrompt: "" }],
      editing: false,
    });
  };
  const saveAssetPrompts = (updated: Record<string, string>) => {
    if (!promptModal) return;
    const ids = new Set(promptModal.items.map((x) => x.id));
    if (promptModal.items[0]?.kind === "overlay") {
      setOverlays((cur) => cur.map((item) => (ids.has(item.id) ? { ...item, prompt: updated[item.id] ?? "" } : item)));
    } else {
      setPictures((cur) => cur.map((item) => (ids.has(item.id) ? { ...item, prompt: updated[item.id] ?? "" } : item)));
    }
    setPromptModal(null);
  };
  const [brief, setBrief] = useState(initialBrief);
  const [nudge, setNudge] = useState<"reference" | "footage" | null>(null);
  const refUrl = useObjectUrl(reference);
  const footUrl = useObjectUrl(footage[0] ?? null);
  const refInput = useRef<HTMLInputElement>(null);
  const footInput = useRef<HTMLInputElement>(null);
  const briefId = useId();
  const briefRef = useRef<HTMLTextAreaElement>(null);

  const intake = (): Intake => ({
    ...opts,
    aiImages: false,
    mode,
    reference: mode === "reference" && !savedStyle ? reference : null,
    savedStyleId: mode === "reference" ? (savedStyle?.id ?? null) : null,
    footage,
    pictures: pictures.length ? pictures.map((p) => p.file) : undefined,
    picturePrompts: pictures.length ? pictures.map((p) => p.prompt) : undefined,
    overlays: overlays.length ? overlays.map((o) => o.file) : undefined,
    overlayPrompts: overlays.length ? overlays.map((o) => o.prompt) : undefined,
    brief: brief.trim(),
  });
  const submit = () => {
    if (mode === "reference" && !reference && !savedStyle) return flag("reference");
    if (!footage.length) return flag("footage");
    // only pictures & overlay clips handed over here are analyzed and placed by Edity (that costs credits)
    handOver(pictures.map((p) => p.file));
    handOverOverlays(overlays.map((o) => o.file));
    pictures.forEach((p) => setAssetPrompt(p.file, p.prompt));
    overlays.forEach((o) => setAssetPrompt(o.file, o.prompt));
    onSubmit(intake());
  };
  const flag = (what: "reference" | "footage") => {
    setNudge(what);
    if (what === "reference") refInput.current?.click();
    if (what === "footage") footInput.current?.click();
    window.setTimeout(() => setNudge(null), 2400);
  };

  const addFootage = (files: File[]) => {
    const clips = files.filter(isVideo);
    if (clips.length) setFootage((cur) => [...cur, ...clips].slice(0, MAX_CLIPS));
  };
  const takeReference = (files: File[]) => {
    const f = files.find(isVideo);
    if (f) setReference(f);
  };

  const showingSample = mode === "reference" && !reference && !savedStyle;
  const isProPlan = account?.plan === "pro";
  const proDiscountPct = isProPlan && cost?.proDiscountPct ? cost.proDiscountPct : 0;
  const estimateFor = (tier: AITier) => {
    if (!cost) return null;
    const base = cost.tiers ? (mode === "reference" ? cost.tiers[tier].clipWithReference : cost.tiers[tier].clip) : mode === "reference" ? cost.reference : cost.clip;
    return tier === "pro" && proDiscountPct > 0 ? Math.max(1, Math.round(base * (1 - proDiscountPct / 100))) : base;
  };
  const about = (tier: AITier) => {
    const n = estimateFor(tier);
    return n ? `ประมาณ ${n} เครดิต` : undefined;
  };
  const clipCost = estimateFor(opts.tier);
  const picturesCost = pictures.length > 0 && cost?.pictures ? pictureCredits(cost.pictures, pictures.length) : 0;
  const overlaysCost = overlays.length > 0 && cost?.overlays ? pictureCredits(cost.overlays, overlays.length) : 0;
  const total = clipCost === null ? null : clipCost + picturesCost + overlaysCost;
  const trial = account?.status === "trial";

  const missing = mode === "reference" && !reference && !savedStyle ? "reference" : !footage.length ? "footage" : null;
  const go = missing === "reference" ? "เลือกคลิปต้นแบบ" : missing === "footage" ? "เลือกคลิปของคุณ" : mode === "reference" ? "ตัดตามคลิปต้นแบบ" : "ให้ Edity ตัดให้";

  const footageZone = (
    <Zone
      title="คลิปของคุณ"
      hint={`คลิปที่ต้องการตัดต่อ ใส่ได้สูงสุด ${MAX_CLIPS} คลิป`}
      files={footage}
      url={footUrl}
      next={!footage.length && missing === "footage"}
      nudge={nudge === "footage"}
      onPick={() => footInput.current?.click()}
      onDropFiles={addFootage}
      onClear={() => setFootage([])}
      pickAgain={footage.length < MAX_CLIPS ? "เพิ่มคลิป" : undefined}
      className={mode === "brief" ? "lg:h-full" : undefined}
    />
  );

  return (
    <div>
      <input
        ref={refInput}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        hidden
        onChange={(e) => {
          takeReference(Array.from(e.target.files ?? []));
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
          addFootage(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="px-1 sm:px-2">
          <div className="flex items-end justify-between gap-3">
            <PageHead title="ตัดคลิปใหม่" sub="ใส่คลิปแล้วกดตัด ผลลัพธ์เปิดแก้ต่อใน Editor ได้ทุกชิ้น" className="min-w-0 flex-1" />
            <Star size={96} className="-mb-1 lg:hidden short:hidden" />
          </div>
          <Segmented<DeskMode>
            label="วิธีบอก Edity"
            value={mode}
            onChange={setMode}
            className="mt-4 max-sm:w-full"
            options={[
              ["reference", <Label key="r" short="ตัดตามต้นแบบ" full={WAYS.reference} />],
              ["brief", <Label key="b" short="ให้ Edity คิดให้" full={WAYS.brief} />],
            ]}
          />
        </div>
        {/* น้อง Edity stands on the summary: the picture ends where the card begins */}
        <div className="-mb-5 hidden items-end justify-end overflow-hidden pr-3 lg:flex short:hidden">
          <Star size={184} priority className="-mb-13" />
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 md:gap-5">
          {notice}

          {/* ---------------- the clips ---------------- */}
          <Card aria-label="คลิปที่จะตัด">
            {mode === "reference" ? (
              <>
                {saved.length > 0 && (
                  <div className="mb-4">
                    <p className="mb-2 text-sm font-medium">สไตล์ที่ Edity จำไว้</p>
                    <div className="flex flex-wrap gap-1.5">
                      {saved.map((x) => (
                        <button key={x.id} type="button" aria-pressed={savedId === x.id} onClick={() => setSavedId(savedId === x.id ? null : x.id)} className={chipClass(savedId === x.id)}>
                          {x.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 sm:gap-4">
                  {savedStyle ? (
                    <div className="flex min-h-40 flex-col justify-end rounded-2xl bg-ink p-5 text-white [--raise-hover:var(--n-100)] [--raise:var(--n-0)]">
                      <span className="text-sm text-n-300">สไตล์ที่บันทึกไว้</span>
                      <span className="mt-0.5 text-xl font-semibold">{savedStyle.name}</span>
                      <Button size="sm" variant="line" className="mt-4 self-start" onClick={() => setSavedId(null)}>
                        เอาออก
                      </Button>
                    </div>
                  ) : (
                    <Zone
                      title="คลิปต้นแบบ"
                      hint="คลิปตัวอย่างที่อยากให้ทำตาม 1 คลิป"
                      files={reference ? [reference] : []}
                      url={refUrl}
                      playing={!still}
                      next={!reference}
                      nudge={nudge === "reference"}
                      onPick={() => refInput.current?.click()}
                      onDropFiles={takeReference}
                      onClear={() => setReference(null)}
                      pickAgain="เปลี่ยนคลิป"
                    />
                  )}
                  {footageZone}
                </div>
                <div className="mt-5 border-t border-line-2 pt-4">
                  {showingSample ? (
                    <Sample still={still} />
                  ) : (
                    <>
                      <p className="text-sm font-medium">{savedStyle ? "Edity จำไว้ว่าคุณตัดแบบนี้" : "Edity จะอ่านจากคลิปของคุณ"}</p>
                      {savedStyle ? (
                        <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                          {savedStyle.notes.slice(0, 5).map((t, i) => (
                            <Note as="li" key={t} stick delay={i * 70} className="!py-2.5 text-sm">
                              {t}
                            </Note>
                          ))}
                        </ul>
                      ) : (
                        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm text-ink-2 sm:grid-cols-2">
                          {WILL_READ.map((t) => (
                            <li key={t} className="flex gap-2.5">
                              <Dash /> {t}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
                  <div>
                    <label htmlFor={briefId} className="font-medium">
                      อยากได้คลิปแบบไหน <span className="text-sm font-normal text-ink-2">ไม่พิมพ์ก็ได้</span>
                    </label>
                    <textarea
                      ref={briefRef}
                      id={briefId}
                      value={brief}
                      onChange={(e) => setBrief(e.target.value)}
                      rows={4}
                      placeholder={"เช่น ตัดรีวิวน้ำหอมให้วัยรุ่น เน้นว่ากลิ่นติดทน\nใส่ราคา 290 บาท ปิดท้ายชวนกดตะกร้า"}
                      className={cn(areaClass, "mt-2 block resize-none")}
                    />
                    <p className="mb-2 mt-4 text-sm font-medium">แนวคลิป</p>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="แนวคลิป">
                      {VIBES.map((v) => (
                        <button
                          key={v.label}
                          type="button"
                          role="radio"
                          aria-checked={opts.vibe === v.id}
                          title={v.id ? STYLE_PRESETS[v.id] : "Edity เลือกแนวจากคำสั่งและเนื้อหาคลิป"}
                          onClick={() => set(v.id === "lemon8-minimal" ? { vibe: v.id, platform: "lemon8" } : { vibe: v.id })}
                          className={chipClass(opts.vibe === v.id, "!px-3.5")}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {footageZone}
                </div>
                <div className="mt-5 border-t border-line-2 pt-4">
                  <p className="text-sm font-medium">ตัวอย่างที่กดใช้ได้เลย</p>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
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
                          "min-h-11 rounded-2xl px-4 py-2.5 text-left text-sm transition-[background-color,box-shadow]",
                          brief === ex ? "bg-white shadow-[inset_0_0_0_1.5px_var(--ink)]" : "bg-raise text-n-700 hover:bg-raise-hover hover:text-ink",
                        )}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </Card>

          {/* ---------------- how to cut them ---------------- */}
          <Card aria-label="ตั้งค่าการตัด">
            <p className="mb-2 text-sm font-medium">โหมดตัดต่อ</p>
            <Options<AITier>
              label="โหมดตัดต่อ"
              value={opts.tier}
              onChange={(tier) => set({ tier })}
              options={[
                { key: "pro", title: TIERS.pro, text: "ดูคลิปและตรวจงานละเอียดทุกขั้น เหมาะกับงานลูกค้าและคลิปสำคัญ", foot: about("pro") },
                { key: "balanced", title: TIERS.balanced, text: "ตัดไวและประหยัดเครดิตลงราว 30% โดยยังวางแผนตัดต่อระดับโปรครบถ้วน", foot: about("balanced") },
              ]}
            />
            <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 sm:gap-4">
              <div>
                <p className="mb-2 text-sm font-medium">ลงที่</p>
                <Chips<Platform> label="ลงที่" options={PLATFORMS} value={[opts.platform]} onChange={([platform]) => set({ platform })} single />
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">ความยาว</p>
                <Chips label="ความยาว" options={LENGTHS} value={[String(opts.length) as "0"]} onChange={([v]) => set({ length: Number(v) })} single />
              </div>
            </div>
            {mode === "reference" ? (
              <Field
                label="บอกเพิ่มได้"
                optional
                className="mt-5"
                hint={
                  overlays.length > 0 || pictures.length > 0
                    ? "Edity จะวิเคราะห์ไฟล์ที่แนบมา แล้วถามก่อนตัดว่าจะให้วางแบบไหนและช่วงไหนของคลิป"
                    : brief.trim()
                      ? "มีคำสั่งเพิ่ม Edity จะถามกลับ 2–3 ข้อก่อนตัด เพื่อให้ตรงกับที่คุณต้องการ"
                      : undefined
                }
              >
                <input
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
                  }}
                  aria-label="อยากบอกอะไรเพิ่ม"
                  placeholder="เช่น ขอสั้นลงเหลือ 30 วิ"
                  className={inputClass}
                />
              </Field>
            ) : (
              <p className="mt-5 text-sm text-ink-2">ก่อนตัด Edity จะถามสั้น ๆ เช่น ระดับความกระชับ รูปแบบซับ เสียงเอฟเฟกต์ และตำแหน่งไฟล์แนบ กดเลือกหรือพิมพ์เองได้เลย</p>
            )}

            <p className="mt-6 text-sm font-medium">
              ใส่เพิ่มได้ <span className="font-normal text-ink-2">ไม่บังคับ</span>
            </p>
            <div className="mt-1 divide-y divide-line-2">
              <Tray
                kind="picture"
                icon="image"
                title="รูปภาพประกอบ"
                sub={`รูปสินค้าหรือรีวิว สูงสุด ${MAX_USER_PICTURES} รูป บอกจุดที่อยากให้วางได้`}
                items={pictures}
                max={MAX_USER_PICTURES}
                note={pictureNote}
                accept={PICTURE_ACCEPT}
                pick="อัปโหลดรูป"
                info={
                  <InfoDot label="เครดิตที่ใช้เมื่อให้ Edity วางรูป">
                    ให้ Edity อ่านและวางรูปให้ตรงจังหวะคำพูด ใช้เครดิตมากกว่าตัดคลิปอย่างเดียว
                    {cost?.pictures ? ` เพิ่มราว ${pictureCredits(cost.pictures, 1)} เครดิตเมื่อใส่ 1 รูป และราว ${pictureCredits(cost.pictures, cost.pictures.max)} เครดิตเมื่อใส่ครบ ${cost.pictures.max} รูป` : ""}
                    <span className="mt-1.5 block text-ink-2">พิมพ์คำสั่งบอกช่วงเวลาที่จะวางแต่ละรูปได้ หรือสร้างภาพใหม่ด้วย AI ก่อนนำมาใส่</span>
                  </InfoDot>
                }
                extra={
                  <Button size="sm" variant="line" onClick={() => setImageStudioOpen(true)}>
                    สร้างภาพด้วย AI
                  </Button>
                }
                onAdd={(fs) => void addPictures(fs)}
                onEdit={(item) => setPromptModal({ items: [{ id: item.id, file: item.file, kind: "picture", initialPrompt: item.prompt }], editing: true })}
                onRemove={(id) => {
                  setPictures((cur) => cur.filter((x) => x.id !== id));
                  setPictureNote(null);
                }}
              />
              <Tray
                kind="overlay"
                icon="overlay"
                title="คลิปฟุตเทจรอง (B-roll / ซ้อนจอ)"
                sub={`คลิปสาธิตหรือคลิปสินค้า สูงสุด ${MAX_USER_OVERLAYS} คลิป บอกช่วงเวลาและวิธีวางได้`}
                items={overlays}
                max={MAX_USER_OVERLAYS}
                note={overlayNote}
                accept="video/*,.mov,.mp4,.m4v,.webm"
                pick="ใส่คลิปรอง"
                info={
                  <InfoDot label="เครดิตที่ใช้เมื่อให้ Edity วิเคราะห์และวางคลิปฟุตเทจรอง">
                    การวิเคราะห์และวางคลิปฟุตเทจรองใช้เครดิตมากกว่าตัดคลิปหลักอย่างเดียว เพราะ AI ต้องดูเนื้อหาในคลิปรองเพื่อจับจังหวะให้ตรงคำพูด
                    {cost?.overlays ? ` เพิ่มราว ${pictureCredits(cost.overlays, 1)} เครดิตสำหรับ 1 คลิป และราว ${pictureCredits(cost.overlays, cost.overlays.max)} เครดิตเมื่อใส่ครบ ${cost.overlays.max} คลิป` : ""}
                    <span className="mt-1.5 block text-ink-2">ถ้าอยากประหยัดเครดิต ตัดคลิปหลักก่อนแล้วค่อยลากคลิปรองวางใน Editor เองได้ฟรี</span>
                  </InfoDot>
                }
                onAdd={addOverlays}
                onEdit={(item) => setPromptModal({ items: [{ id: item.id, file: item.file, kind: "overlay", initialPrompt: item.prompt }], editing: true })}
                onRemove={(id) => {
                  setOverlays((cur) => cur.filter((x) => x.id !== id));
                  setOverlayNote(null);
                }}
              />
              {memory && <div className="py-3 last:pb-0">{memory}</div>}
            </div>
          </Card>
        </div>

        {/* ---------------- what it comes to, and go ---------------- */}
        <aside aria-label="สรุปก่อนตัด" className="min-w-0 self-start lg:sticky lg:top-28 low:static">
          <div className="card">
            <div className="hidden lg:block">
              <div className="relative grid h-52 place-items-center rounded-2xl bg-sky-tint low:hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/home/after.jpg" alt="" className="aspect-[9/16] h-46 rounded-xl object-cover shadow-object" />
                <span className="absolute bottom-5 rounded-full bg-white px-3 py-1 text-xs font-medium shadow-note">ตัวอย่างผลลัพธ์</span>
              </div>
              <dl className="mt-2">
                <Pair name="วิธีตัด">{WAYS[mode]}</Pair>
                {footage.length > 0 && <Pair name="คลิปของคุณ">{footage.length} คลิป</Pair>}
                <Pair name="ลงที่">{PLATFORMS.find(([k]) => k === opts.platform)?.[1]}</Pair>
                <Pair name="ความยาว">{LENGTHS.find(([k]) => k === String(opts.length))?.[1]}</Pair>
                {(pictures.length > 0 || overlays.length > 0) && clipCost !== null && <Pair name={`ตัดแบบ${TIERS[opts.tier]}`}>{clipCost} เครดิต</Pair>}
                {pictures.length > 0 && <Pair name={`รูป ${pictures.length} รูป`}>{picturesCost ? `บวกราว ${picturesCost}` : "แนบแล้ว"}</Pair>}
                {overlays.length > 0 && <Pair name={`คลิปรอง ${overlays.length} คลิป`}>{overlaysCost ? `บวกราว ${overlaysCost}` : "แนบแล้ว"}</Pair>}
              </dl>
              {(total !== null || trial) && (
                <p className="mt-2 flex items-baseline justify-between gap-3 border-t border-line-2 pt-3">
                  <span className="text-sm font-medium">{trial ? "บัญชีทดลองใช้" : "ใช้ประมาณ"}</span>
                  {trial ? (
                    <span className="font-semibold">ไม่หักเครดิต</span>
                  ) : (
                    <span className="font-medium">
                      <span className="tnum text-3xl font-semibold">{total}</span> เครดิต
                    </span>
                  )}
                </p>
              )}
              <Button size="lg" onClick={submit} disabled={submitting} className="mt-3 w-full">
                {go}
              </Button>
            </div>
            {onManual && (
              <Button size="lg" variant="line" onClick={() => onManual(intake())} className="w-full lg:mt-2.5" title="เปิด Editor แล้วตัดต่อด้วยตัวเอง">
                ตัดต่อเองใน Editor
              </Button>
            )}
            <p role="status" className={cn("mt-3 text-center text-sm", nudge ? "text-bad" : "text-ink-2")}>
              {nudge ? (
                nudge === "reference" ? (
                  "ใส่คลิปต้นแบบก่อน 1 คลิป"
                ) : (
                  "ใส่คลิปที่ต้องการตัดต่อก่อน"
                )
              ) : signedOut ? (
                <>ให้ AI ตัดต้องเข้าสู่ระบบก่อน{cost ? ` สมัครใหม่ได้ ${cost.bonus} เครดิตฟรี` : ""} กดตัดได้เลย คลิปที่เลือกไว้จะยังอยู่</>
              ) : trial ? (
                "บัญชีทดลองใช้: ให้ AI ตัดได้โดยไม่หักเครดิต"
              ) : account && cost ? (
                <>
                  คุณมี {account.credits.toLocaleString("th-TH")} เครดิต ขั้นตอนที่ไม่สำเร็จไม่คิดเครดิต
                  {opts.tier === "pro" && proDiscountPct > 0 ? ` ราคานี้ลดให้สมาชิก Pro ${proDiscountPct}% แล้ว` : ""}
                </>
              ) : null}
            </p>
          </div>
        </aside>
      </div>

      {/* the same button within reach of a thumb */}
      <SaveBar className="mt-4 justify-between !flex-nowrap lg:hidden">
        <p className="min-w-0 pl-2 text-sm leading-snug">
          {nudge ? (
            <span className="text-bad">{nudge === "reference" ? "ใส่คลิปต้นแบบก่อน 1 คลิป" : "ใส่คลิปที่ต้องการตัดต่อก่อน"}</span>
          ) : trial ? (
            <span className="font-medium">ไม่หักเครดิต</span>
          ) : total !== null ? (
            <>
              <span className="block text-xs text-ink-2">ใช้ประมาณ</span>
              <span className="tnum block text-base font-semibold">{total} เครดิต</span>
            </>
          ) : null}
        </p>
        <Button size="lg" onClick={submit} disabled={submitting} className="max-[359px]:!px-4">
          {go}
        </Button>
      </SaveBar>

      {promptModal && <AssetPromptModal items={promptModal.items} editing={promptModal.editing} onSave={saveAssetPrompts} onSkip={() => setPromptModal(null)} />}
      <AIImageStudioModal open={imageStudioOpen} remainingSlots={Math.max(0, MAX_USER_PICTURES - pictures.length)} onAttachToClip={attachGeneratedPicture} onClose={() => setImageStudioOpen(false)} />
    </div>
  );
}

/** the long name of a way of working where there is room for it */
function Label({ short, full }: { short: string; full: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{full}</span>
    </>
  );
}

/** a sample reference beside what Edity reads from it: pointing at a trait shows where it is on the picture */
function Sample({ still }: { still: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const region = hover === null ? undefined : SAMPLE_TRAITS[hover].region;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">Edity อ่านจากคลิปต้นแบบนี้ได้ว่า</p>
        <SampleTag />
      </div>
      <div className="mt-3 flex items-start gap-4">
        <div className="relative aspect-[9/16] w-24 shrink-0 overflow-hidden rounded-xl bg-n-900 sm:w-30">
          {still ? (
            // less motion asked for: the sample rests on its still frame
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/brand/tpl/full.jpg" alt="" className="h-full w-full object-cover" />
          ) : (
            <video src="/brand/tpl/full.mp4" poster="/brand/tpl/full.jpg" muted loop autoPlay playsInline aria-hidden className="h-full w-full object-cover" />
          )}
          {region && (
            <span
              key={hover}
              aria-hidden
              className="pointer-events-none absolute rounded-sm outline-2 outline-offset-2 outline-white transition-opacity duration-200 starting:opacity-0"
              style={{ ...region, outlineStyle: "solid", boxShadow: "0 0 0 9999px rgb(14 17 20 / 0.5)" }}
            />
          )}
        </div>
        <ul className="grid min-w-0 flex-1 justify-items-start gap-2">
          {SAMPLE_TRAITS.map((t, i) => (
            <Note as="li" key={t.text} className="cursor-default !p-0 text-sm transition-shadow" style={{ boxShadow: hover === i && t.region ? "inset 0 0 0 1.5px var(--ink)" : undefined }}>
              <span onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="block px-3.5 py-2.5 sm:px-4 sm:py-3">
                {t.text}
              </span>
            </Note>
          ))}
        </ul>
      </div>
      {/* on a desk the result stands in the summary card */}
      <div className="mt-4 flex items-center gap-3 lg:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/home/before.jpg" alt="คลิปก่อนตัด" className="aspect-[9/16] w-14 shrink-0 rounded-lg object-cover" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/home/after.jpg" alt="คลิปที่ได้" className="aspect-[9/16] w-14 shrink-0 rounded-lg object-cover" />
        <p className="min-w-0 text-sm text-ink-2">
          <span className="block font-medium text-ink">ก่อนตัด และคลิปที่ได้</span>
          ตัดตามสไตล์ข้างบน แล้วเปิดแก้ต่อใน Editor ได้ทุกชิ้น
        </p>
      </div>
    </>
  );
}

/** where a clip goes: empty it asks for one, filled it shows the first and names the rest */
function Zone({
  title,
  hint,
  files,
  url,
  playing,
  next,
  nudge,
  onPick,
  onDropFiles,
  onClear,
  pickAgain,
  className,
}: {
  title: string;
  hint: string;
  files: File[];
  /** the first file */
  url: string | null;
  /** plays on its own instead of resting on a frame */
  playing?: boolean;
  /** the next thing to tap: a soft ring breathes around the button */
  next?: boolean;
  nudge?: boolean;
  onPick: () => void;
  onDropFiles: (files: File[]) => void;
  onClear: () => void;
  /** what the button says once a clip is in; none = there is no room for more */
  pickAgain?: string;
  className?: string;
}) {
  const [over, setOver] = useState(false);
  const drop = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      onDropFiles(Array.from(e.dataTransfer.files));
    },
  };
  if (!files.length)
    return (
      <button
        type="button"
        onClick={onPick}
        {...drop}
        data-over={over ? "" : undefined}
        className={cn("dropzone flex w-full items-center gap-4 p-4 text-left sm:min-h-56 sm:flex-col sm:justify-center sm:gap-3 sm:p-6 sm:text-center", nudge && "!border-bad !bg-bad-tint", className)}
      >
        <span className={cn("grid size-13 shrink-0 place-items-center rounded-full bg-ink text-white", next && "attn")}>
          <Upload size={21} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block font-medium">{title}</span>
          <span className="mt-0.5 block text-sm text-ink-2">{hint}</span>
          <span className="block text-xs text-ink-2">MP4, MOV, M4V หรือ WebM</span>
        </span>
      </button>
    );
  return (
    <div {...drop} className={cn("flex gap-4 rounded-2xl bg-n-100 p-3 transition-shadow [--raise-hover:var(--n-50)] [--raise:var(--n-0)]", over && "shadow-[inset_0_0_0_2px_var(--ink)]", className)}>
      <div className="aspect-[9/16] w-26 shrink-0 self-start overflow-hidden rounded-xl bg-n-900">
        {url &&
          (playing ? (
            <video key="playing" src={url} muted loop autoPlay playsInline className="h-full w-full object-cover" />
          ) : (
            <video key="still" src={`${url}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
          ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start justify-center py-1">
        <Tag tone="sky">
          <Check size={13} strokeWidth={2.6} aria-hidden /> ใส่แล้ว
        </Tag>
        <p className="mt-1.5 font-medium">{title}</p>
        {files.length > 1 ? (
          <ol className="w-full text-sm text-ink-2" aria-label={`${files.length} คลิป เรียงตามลำดับ`}>
            {files.map((f, i) => (
              <li key={`${f.name}-${f.lastModified}-${i}`} className="flex gap-1.5">
                <span className="tnum shrink-0">{i + 1}</span>
                <span className="truncate">{f.name}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="w-full truncate text-sm text-ink-2">{files[0].name}</p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {pickAgain && (
            <Button size="sm" variant="line" onClick={onPick}>
              {pickAgain}
            </Button>
          )}
          <Button size="sm" variant="quiet" onClick={onClear}>
            เอาออก
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Extra files for Edity to place in the clip: the creator's pictures, or second clips (B-roll, picture in
 * picture). Each can carry a note on where it goes; tapping one opens that note.
 */
function Tray({
  kind,
  icon,
  title,
  sub,
  info,
  items,
  max,
  note,
  accept,
  pick,
  extra,
  onAdd,
  onEdit,
  onRemove,
}: {
  kind: "picture" | "overlay";
  icon: DuoName;
  title: string;
  sub: string;
  info: ReactNode;
  items: AttachedAsset[];
  max: number;
  note: string | null;
  accept: string;
  pick: string;
  extra?: ReactNode;
  onAdd: (files: File[]) => void;
  onEdit: (item: AttachedAsset) => void;
  onRemove: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className="relative py-3"
      onDragOver={(e) => {
        if (!Array.from(e.dataTransfer.types).includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onAdd(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(e) => {
          onAdd(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {over && <span aria-hidden className="pointer-events-none absolute -inset-x-2 inset-y-1 rounded-2xl shadow-[inset_0_0_0_2px_var(--ink)]" />}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <IconTile name={icon} />
        <div className="min-w-0 flex-1 basis-52">
          <p className="flex items-center font-medium">
            {title}
            {info}
          </p>
          <p className="text-sm text-ink-2">{items.length ? `แตะที่ไฟล์เพื่อบอกว่าอยากให้วางตรงไหน ${items.length} จาก ${max}` : sub}</p>
        </div>
        {items.length < max && (
          <div className="flex flex-wrap gap-1.5 max-sm:w-full max-sm:pl-14.5">
            <Button size="sm" variant="line" onClick={() => input.current?.click()}>
              {pick}
            </Button>
            {extra}
          </div>
        )}
      </div>
      {items.length > 0 && (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2" aria-label={kind === "picture" ? "รูปที่ใส่ไว้" : "คลิปรองที่ใส่ไว้"}>
          {items.map((item) => (
            <Attached key={item.id} item={item} kind={kind} onEdit={() => onEdit(item)} onRemove={() => onRemove(item.id)} />
          ))}
        </ul>
      )}
      {note && (
        <p role="status" className="mt-2 text-sm text-bad">
          {note}
        </p>
      )}
    </div>
  );
}

function Attached({ item, kind, onEdit, onRemove }: { item: AttachedAsset; kind: "picture" | "overlay"; onEdit: () => void; onRemove: () => void }) {
  const url = useObjectUrl(item.file);
  const said = item.prompt.trim();
  return (
    <li className="flex items-center rounded-2xl bg-n-100 pr-1">
      <button type="button" onClick={onEdit} className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left">
        <span className={cn("h-14 shrink-0 overflow-hidden rounded-xl bg-n-900", kind === "picture" ? "w-14" : "w-18")}>
          {url &&
            (kind === "picture" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="" className="h-full w-full object-cover" />
            ) : (
              <video src={`${url}#t=0.3`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
            ))}
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-medium">{item.file.name}</span>
          <span className={cn("mt-0.5 block", said ? "line-clamp-2 text-ink-2" : "text-sky-deep group-hover:underline")}>{said || "บอกตำแหน่งที่จะวาง"}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={kind === "picture" ? `เอารูป ${item.file.name} ออก` : `เอาคลิปรอง ${item.file.name} ออก`}
        className="grid size-11 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-n-200 hover:text-ink"
      >
        <X size={16} aria-hidden />
      </button>
    </li>
  );
}

/**
 * A small round "i" with a note. The note shows on hover, on keyboard focus and on tap; a second
 * tap or Escape puts it away. The dot is a real button, so it is reachable and announced.
 * Place it inside a `relative` box: the note opens under that box's first line, as wide as the box allows.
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
        className="-my-3 ml-0.5 grid size-9 place-items-center rounded-full pointer-coarse:size-11"
      >
        <span aria-hidden className={cn("grid size-5 place-items-center rounded-full text-xs font-medium leading-none transition-colors", show ? "bg-ink text-white" : "bg-n-200 text-n-700")}>
          i
        </span>
      </button>
      {/* the padding above keeps the pointer inside on its way from the dot to the note */}
      <span id={id} role="tooltip" hidden={!show} className="absolute left-0 top-9 z-30 w-[min(360px,100%)] pt-1 sm:left-14.5">
        <span className="pop block !rounded-2xl p-4 text-sm font-normal text-ink">{children}</span>
      </span>
    </span>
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
