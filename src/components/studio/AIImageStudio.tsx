"use client";

/**
 * Standalone AI Image Studio for creators:
 * - Generate high-taste images tuned for Thai TikTok / Reels / Lemon8 videos via Gemini / OpenAI
 * - Iterate & refine prompts freely until satisfied (generate as many variations as needed)
 * - Download any image directly, OR 1-click attach it straight into the video editor's picture tray
 *
 * Reusable in two contexts:
 * - `mode="page"`  (/images standalone route — can select images and send to /studio)
 * - `mode="modal"` (opened directly from Studio composer — 1-click adds image into clip pictures)
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Check, Download, ImagePlus, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import {
  IMAGE_STUDIO_ASPECTS,
  IMAGE_STUDIO_STYLES,
  type ImageProvider,
  type ImageStudioAspect,
  type ImageStudioStyle,
} from "@/lib/ai/contracts";
import { pictureToFile, requestPicture } from "@/lib/ai/images";
import { aiStatus } from "@/lib/api/ai";
import { needsSignIn, outOfCredits, signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { useCheckout } from "@/lib/billing/checkout-store";
import { handOver, useIntake } from "@/lib/studio/intake";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/util/format";

export interface GeneratedStudioImage {
  id: string;
  file: File;
  previewUrl: string;
  prompt: string;
  enhancedPrompt?: string;
  style: ImageStudioStyle;
  aspect: ImageStudioAspect;
  provider: ImageProvider;
  transparent: boolean;
  width: number;
  height: number;
  createdAt: number;
}

const STYLE_KEYS = Object.keys(IMAGE_STUDIO_STYLES) as ImageStudioStyle[];

const ASPECT_LABELS: Record<ImageStudioAspect, { label: string; hint: string }> = {
  "1:1": { label: "1:1 จัตุรัส", hint: "ป๊อปกลางจอ / PiP" },
  "3:4": { label: "3:4 แนวตั้ง", hint: "Lemon8 / การ์ดแนวตั้ง" },
  "9:16": { label: "9:16 เต็มจอ", hint: "TikTok / Reels เต็มจอ" },
  "4:3": { label: "4:3 แนวนอน", hint: "ฉากกว้าง / บรรยากาศ" },
};

const STARTER_PROMPTS: { label: string; prompt: string; style: ImageStudioStyle; aspect: ImageStudioAspect }[] = [
  {
    label: "ผู้ชายสะอาดเสื้อลินิน",
    prompt: "ผู้ชายเอเชียลุคสะอาดตา ใส่เสื้อเชิ้ตผ้าลินินสีขาว ยืนรับลมริมทะเล แสงแดดตอนเช้าละมุน เป็นธรรมชาติ",
    style: "mood-scene",
    aspect: "1:1",
  },
  {
    label: "โน้ตกลิ่นกุหลาบ-ราสป์เบอร์รี (ไดคัท)",
    prompt: "ดอกกุหลาบชมพูอ่อนคู่กับผลราสป์เบอร์รีสด มีหยดน้ำเล็กน้อย ถ่ายสตูดิโอคมชัด",
    style: "product-cutout",
    aspect: "1:1",
  },
  {
    label: "ผิวฉ่ำโกลว์ Editorial",
    prompt: "ภาพโคลสอัพหยดเซรั่มใสบนแผ่นกระจกใส แสงแดดธรรมชาติส่องผ่าน มินิมอลโทนอุ่นคลีน",
    style: "editorial-photo",
    aspect: "3:4",
  },
  {
    label: "สติกเกอร์แป้งเด็กน่ารัก",
    prompt: "ก้อนเมฆสีขาวนุ่ม ๆ คู่กับฟองสบู่ใสและขวดแป้งสีพาสเทล ลายเส้นมินิมอลน่ารัก",
    style: "cute-sticker",
    aspect: "1:1",
  },
];

export function AIImageStudio({
  mode = "page",
  onAttachToClip,
  remainingSlots,
  onClose,
}: {
  mode?: "page" | "modal";
  /** modal mode: adds the chosen generated File straight into Studio's uploaded pictures */
  onAttachToClip?: (file: File, suggestedPrompt?: string) => void;
  /** modal mode: how many picture slots remain in Studio */
  remainingSlots?: number;
  onClose?: () => void;
}) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const openCheckout = useCheckout((s) => s.openCheckout);

  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<ImageStudioStyle>("mood-scene");
  const [aspect, setAspect] = useState<ImageStudioAspect>("1:1");
  const [provider, setProvider] = useState<ImageProvider>("gemini");
  const [ready, setReady] = useState<{ gemini: boolean; openai: boolean } | null>(null);
  const [imageCreditHint, setImageCreditHint] = useState<number | null>(null);

  const [busy, setBusy] = useState<null | { started: number }>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [gallery, setGallery] = useState<GeneratedStudioImage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attachedIds, setAttachedIds] = useState<Set<string>>(new Set());
  const [pickedForStudio, setPickedForStudio] = useState<Set<string>>(new Set());

  const abortRef = useRef<AbortController | null>(null);
  const galleryRef = useRef<GeneratedStudioImage[]>([]);
  useEffect(() => {
    galleryRef.current = gallery;
  }, [gallery]);

  // Revoke preview URLs on unmount (except files handed off to Studio)
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let live = true;
    aiStatus()
      .then((st) => {
        if (!live) return;
        const r = { gemini: !!st.images?.gemini, openai: !!st.images?.openai };
        setReady(r);
        if (!r.gemini && r.openai) setProvider("openai");
        if (st.credits?.typical?.image) setImageCreditHint(st.credits.typical.image);
      })
      .catch(() => live && setReady({ gemini: false, openai: false }));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [busy]);

  const activeImage = gallery.find((g) => g.id === selectedId) ?? gallery[0] ?? null;
  const elapsedSec = busy ? Math.max(0, Math.round((now - busy.started) / 1000)) : 0;
  const noProvider = ready !== null && !ready.gemini && !ready.openai;

  const generate = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setError("พิมพ์อธิบายภาพที่อยากได้ก่อน เช่น ผู้ชายใส่เสื้อลินินสีขาวริมทะเล");
      return;
    }
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    setError(null);
    setAuthNeeded(false);
    setNow(Date.now());
    setBusy({ started: Date.now() });
    try {
      const look = IMAGE_STUDIO_STYLES[style].look;
      const pic = await requestPicture({
        source: provider,
        text: cleanPrompt,
        look,
        style,
        aspect,
        enhance: true,
        signal: ctl.signal,
      });
      const built = await pictureToFile(pic, cleanPrompt.slice(0, 40));
      const entry: GeneratedStudioImage = {
        id: `gen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        file: built.file,
        previewUrl: built.previewUrl,
        prompt: cleanPrompt,
        enhancedPrompt: pic.enhancedPrompt,
        style,
        aspect,
        provider,
        transparent: !!pic.transparent || !!pic.whiteBackground || IMAGE_STUDIO_STYLES[style].transparent,
        width: built.width,
        height: built.height,
        createdAt: Date.now(),
      };
      setGallery((cur) => [entry, ...cur]);
      setSelectedId(entry.id);
      if (mode === "page") {
        setPickedForStudio((cur) => new Set(cur).add(entry.id));
      }
      void useSession.getState().refreshCredits();
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      if (needsSignIn(e)) {
        setAuthNeeded(true);
        setError("เข้าสู่ระบบก่อนสร้างภาพด้วย AI");
        return;
      }
      if (outOfCredits(e)) {
        setError("เครดิตไม่พอสำหรับสร้างภาพ เติมเครดิตแล้วสร้างต่อได้ทันที");
        openCheckout({ kind: "credits", sub: "เติมเครดิตเพื่อสร้างภาพด้วย AI" });
        return;
      }
      setError((e as Error).message || "สร้างภาพไม่สำเร็จ ลองปรับคำอธิบายแล้วลองใหม่");
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setBusy(null);
    }
  };

  const downloadImage = (img: GeneratedStudioImage) => {
    const a = document.createElement("a");
    a.href = img.previewUrl;
    a.download = img.file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleAttach = (img: GeneratedStudioImage) => {
    if (!onAttachToClip) return;
    setAttachedIds((cur) => new Set(cur).add(img.id));
    onAttachToClip(img.file, img.prompt);
  };

  const sendToStudio = () => {
    const chosen = gallery.filter((g) => pickedForStudio.has(g.id));
    const list = chosen.length ? chosen : activeImage ? [activeImage] : [];
    if (!list.length) return;
    const files = list.slice(0, 6).map((x) => x.file);
    handOver(files);
    useIntake.getState().stagePictures(list.slice(0, 6).map((x) => ({ file: x.file, prompt: "" })));
    router.push("/studio");
  };

  const loadIntoEditor = (img: GeneratedStudioImage) => {
    setPrompt(img.prompt);
    setStyle(img.style);
    setAspect(img.aspect);
    setProvider(img.provider);
  };

  const togglePick = (id: string) => {
    setPickedForStudio((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const modal = mode === "modal";

  return (
    <div className={cn(modal ? "flex flex-col" : "mx-auto max-w-[1240px] px-4 pb-14 pt-8 sm:px-6 md:pt-10")}>
      {/* Header */}
      <div className={cn("flex items-start justify-between gap-3", modal ? "border-b border-line-2 px-5 py-4" : "mb-6")}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className={cn("font-bold leading-tight tracking-[-0.01em] text-ink", modal ? "text-xl" : "text-2xl md:text-3xl")}>
              สร้างภาพด้วย AI สำหรับคลิปของคุณ
            </h1>
            {imageCreditHint ? (
              <span className="rounded-full bg-n-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-2">
                ราว {imageCreditHint} เครดิต/ภาพ
              </span>
            ) : null}
          </div>
          <p className="mt-1 max-w-[66ch] text-sm text-ink-2">
            สั่งสร้างภาพประกอบ ภาพฟีลลิ่ง หรือภาพไดคัทด้วย System Prompt ที่ปรับแต่งมาเพื่อครีเอเตอร์ไทยโดยเฉพาะ ปรับแก้จนถูกใจ แล้วดาวน์โหลดหรือกดใส่เข้าคลิปได้ทันที
          </p>
        </div>
        {modal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-n-100 hover:text-ink"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Main 2-column workspace */}
      <div className={cn("grid gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]", modal && "overflow-y-auto px-5 py-5")}>
        {/* Left: Controls */}
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ai-studio-prompt" className="text-sm font-semibold text-ink">
                อธิบายภาพที่อยากได้ (ภาษาไทยหรืออังกฤษ)
              </label>
              <span className="text-xs tabular-nums text-muted">{prompt.length}/400</span>
            </div>
            <textarea
              id="ai-studio-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) void generate();
              }}
              rows={3}
              maxLength={400}
              placeholder="เช่น ผู้ชายแต่งตัวสะอาดใส่เสื้อลินินสีขาวริมทะเล แสงแดดตอนเช้าละมุน หรือ ผลราสป์เบอร์รีสดและดอกกุหลาบชมพู"
              className="mt-2 w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-muted focus:border-ink"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setPrompt(s.prompt);
                    setStyle(s.style);
                    setAspect(s.aspect);
                    setError(null);
                  }}
                  className="rounded-full border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Style presets */}
          <div>
            <p className="text-sm font-semibold text-ink">สไตล์ภาพ (ปรับโทนเพื่อคลิป KOL ไทย)</p>
            <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="สไตล์ภาพ">
              {STYLE_KEYS.map((k) => {
                const item = IMAGE_STUDIO_STYLES[k];
                const active = style === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setStyle(k)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-colors",
                      active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-n-400",
                    )}
                  >
                    <p className="text-sm font-semibold leading-snug">{item.label}</p>
                    <p className={cn("mt-0.5 text-xs leading-snug", active ? "text-n-300" : "text-ink-2")}>{item.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect ratio + Provider */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-ink-2">สัดส่วนภาพ</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="สัดส่วนภาพ">
                {IMAGE_STUDIO_ASPECTS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={aspect === a}
                    onClick={() => setAspect(a)}
                    title={ASPECT_LABELS[a].hint}
                    className={cn(
                      "rounded-xl border px-2.5 py-2 text-left text-xs transition-colors",
                      aspect === a ? "border-ink bg-ink font-semibold text-white" : "border-line bg-white text-ink hover:border-n-400",
                    )}
                  >
                    <span className="block font-semibold">{ASPECT_LABELS[a].label}</span>
                    <span className={cn("block text-[11px]", aspect === a ? "text-n-300" : "text-muted")}>{ASPECT_LABELS[a].hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-ink-2">โมเดลสร้างภาพ</p>
              <div className="mt-1.5 space-y-1.5" role="radiogroup" aria-label="โมเดลสร้างภาพ">
                {(
                  [
                    { id: "gemini" as const, label: "Gemini Nano Banana", desc: "คมชัด สมจริง เร็ว รองรับพื้นหลังโปร่ง" },
                    { id: "openai" as const, label: "OpenAI GPT Image", desc: "รายละเอียดแน่น คุมองค์ประกอบแม่นยำ" },
                  ] as const
                ).map((m) => {
                  const disabled = ready !== null && !ready[m.id];
                  const active = provider === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={disabled}
                      onClick={() => setProvider(m.id)}
                      className={cn(
                        "w-full rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                        active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-n-400",
                      )}
                    >
                      <span className="block text-xs font-semibold">{m.label}</span>
                      <span className={cn("block text-[11px]", active ? "text-n-300" : "text-muted")}>
                        {disabled ? "ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์" : m.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action button */}
          <div className="space-y-2 pt-1">
            {busy ? (
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-n-50 px-4 py-3 text-sm">
                <Loader2 size={18} className="shrink-0 animate-spin text-ink" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">กำลังสร้างภาพให้คุณ…</p>
                  <p className="text-xs tabular-nums text-ink-2">ใช้เวลาราว 8–15 วินาที ({elapsedSec} วิ)</p>
                </div>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink-2 hover:text-ink"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <Button
                size="lg"
                onClick={() => void generate()}
                disabled={noProvider}
                className="w-full justify-center"
              >
                <Sparkles size={17} />
                {gallery.length > 0 ? "สร้างภาพใหม่" : "สร้างภาพด้วย AI"}
              </Button>
            )}

            {error && (
              <div role="alert" className="rounded-xl bg-bad-tint px-3.5 py-2.5 text-sm text-bad">
                <p>{error}</p>
                {authNeeded && (
                  <Link href={signInHref(mode === "page" ? "/images" : "/studio")} className="mt-1 inline-block font-semibold underline">
                    ไปหน้าเข้าสู่ระบบ
                  </Link>
                )}
              </div>
            )}

            {user && (
              <p className="text-xs text-muted">
                คุณมี {user.credits.toLocaleString("th-TH")} เครดิต · สร้างกี่ภาพก็ได้จนกว่าจะถูกใจ ระบบคิดเครดิตเฉพาะภาพที่สร้างสำเร็จ
              </p>
            )}
          </div>
        </div>

        {/* Right: Preview & Session Gallery */}
        <div className="flex flex-col rounded-2xl border border-line bg-n-50/60 p-4 sm:p-5">
          {activeImage ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">ภาพที่สร้างแล้ว ({gallery.length})</p>
                <span className="text-xs text-muted">
                  {IMAGE_STUDIO_STYLES[activeImage.style].label} · {activeImage.aspect} · {activeImage.provider === "openai" ? "OpenAI" : "Gemini"}
                </span>
              </div>

              <div
                className="mt-3 flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-line-2 p-3"
                style={
                  activeImage.transparent
                    ? {
                        backgroundImage:
                          "linear-gradient(45deg, #eceef0 25%, transparent 25%), linear-gradient(-45deg, #eceef0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eceef0 75%), linear-gradient(-45deg, transparent 75%, #eceef0 75%)",
                        backgroundSize: "18px 18px",
                        backgroundPosition: "0 0, 0 9px, 9px -9px, -9px 0",
                        backgroundColor: "#ffffff",
                      }
                    : { backgroundColor: "#ffffff" }
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeImage.previewUrl}
                  alt={activeImage.prompt}
                  className="max-h-[400px] w-auto rounded-lg object-contain shadow-sm"
                />
              </div>

              <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-2">คำสั่ง: {activeImage.prompt}</p>

              {/* Primary actions on active image */}
              <div className="mt-4 flex flex-wrap gap-2">
                {modal && onAttachToClip && (
                  <Button
                    size="md"
                    disabled={remainingSlots !== undefined && remainingSlots <= 0 && !attachedIds.has(activeImage.id)}
                    onClick={() => handleAttach(activeImage)}
                  >
                    {attachedIds.has(activeImage.id) ? <Check size={16} /> : <ImagePlus size={16} />}
                    {attachedIds.has(activeImage.id) ? "ใส่เข้าคลิปแล้ว (เพิ่มอีกได้)" : "ใช้รูปนี้ในคลิป"}
                  </Button>
                )}
                <Button size="md" variant="line" onClick={() => downloadImage(activeImage)}>
                  <Download size={16} />
                  ดาวน์โหลดรูป
                </Button>
                <Button size="md" variant="quiet" onClick={() => loadIntoEditor(activeImage)}>
                  <RefreshCw size={15} />
                  ดึงคำสั่งมาปรับแก้
                </Button>
              </div>

              {/* Gallery strip when > 1 generated image */}
              {gallery.length > 1 && (
                <div className="mt-5 border-t border-line-2 pt-4">
                  <p className="text-xs font-medium text-ink-2">
                    ภาพทั้งหมดในรอบนี้ {mode === "page" ? "(แตะเพื่อดู หรือติ๊กเลือกส่งไปตัดคลิปพร้อมกัน)" : "(แตะเพื่อดูหรือเลือกใส่คลิป)"}
                  </p>
                  <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {gallery.map((g) => {
                      const isCur = g.id === activeImage.id;
                      const isPicked = mode === "page" ? pickedForStudio.has(g.id) : attachedIds.has(g.id);
                      return (
                        <div key={g.id} className="relative">
                          <button
                            type="button"
                            onClick={() => setSelectedId(g.id)}
                            className={cn(
                              "block aspect-square w-full overflow-hidden rounded-xl border bg-white transition",
                              isCur ? "border-ink ring-2 ring-ink/20" : "border-line hover:border-n-400",
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={g.previewUrl} alt={g.prompt} className="h-full w-full object-cover" />
                          </button>
                          {mode === "page" ? (
                            <button
                              type="button"
                              onClick={() => togglePick(g.id)}
                              aria-label={isPicked ? "เอาออกจากการส่งไปตัดคลิป" : "เลือกส่งไปตัดคลิป"}
                              className={cn(
                                "absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full border text-white transition",
                                isPicked ? "border-ink bg-ink" : "border-line bg-white/90 text-transparent hover:border-ink",
                              )}
                            >
                              <Check size={11} strokeWidth={3} />
                            </button>
                          ) : isPicked ? (
                            <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-good text-white">
                              <Check size={11} strokeWidth={3} />
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Page-mode handoff bar to Studio */}
              {mode === "page" && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
                  <p className="text-sm text-ink-2">
                    เลือกไว้ <b className="font-semibold text-ink">{pickedForStudio.size || 1}</b> รูป พร้อมนำไปใส่ในคลิปที่ Studio
                  </p>
                  <Button size="sm" onClick={sendToStudio}>
                    นำไปใช้ตัดคลิปใน Studio
                    <ArrowRight size={15} />
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="flex min-h-[340px] flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-ink shadow-sm ring-1 ring-line">
                <Sparkles size={20} />
              </span>
              <p className="mt-4 text-base font-semibold text-ink">พื้นที่สร้างภาพด้วย AI</p>
              <p className="mt-1 max-w-[38ch] text-sm leading-relaxed text-ink-2">
                พิมพ์บอกภาพที่ต้องการ เลือกสไตล์ แล้วกดสร้าง ปรับแก้ได้จนกว่าจะตรงใจ จากนั้นดาวน์โหลดหรือกดใส่เข้าคลิปที่จะตัดต่อได้เลย
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
