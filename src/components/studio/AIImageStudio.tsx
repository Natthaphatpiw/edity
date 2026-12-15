"use client";

/**
 * The image studio: draw a picture for a clip with Gemini or OpenAI, change a picture already made
 * (or the creator's own photo, such as a product shot), then download it or put it in the clip.
 * Pictures are kept on this device per account, so a refresh does not lose what was paid for.
 *
 * Two places use it:
 * - `mode="page"`  (/images): pick pictures and send them to the studio
 * - `mode="modal"` (the studio composer): one tap adds the picture to the clip's pictures
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Check, Download, ImagePlus, Loader2, PenLine, RefreshCw, Trash2, Upload, X } from "lucide-react";
import {
  IMAGE_STUDIO_ASPECTS,
  IMAGE_STUDIO_STYLES,
  type ImageProvider,
  type ImageStudioAspect,
  type ImageStudioStyle,
} from "@/lib/ai/contracts";
import { fileToStudioFile, pictureToFile, requestPicture } from "@/lib/ai/images";
import { aiStatus } from "@/lib/api/ai";
import { needsSignIn, outOfCredits, signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { useCheckout } from "@/lib/billing/checkout-store";
import { handOver, useIntake } from "@/lib/studio/intake";
import { dropShelf, loadShelf, putShelf, type ShelfImage } from "@/lib/studio/image-shelf";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/util/format";

type StudioImage = ShelfImage & { previewUrl: string };

const STYLE_KEYS = Object.keys(IMAGE_STUDIO_STYLES) as ImageStudioStyle[];

const ASPECT_LABELS: Record<ImageStudioAspect, { label: string; hint: string }> = {
  "1:1": { label: "1:1 จัตุรัส", hint: "วางกลางจอหรือมุมจอ" },
  "3:4": { label: "3:4 แนวตั้ง", hint: "การ์ดแนวตั้ง Lemon8" },
  "9:16": { label: "9:16 เต็มจอ", hint: "เต็มจอ TikTok และ Reels" },
  "4:3": { label: "4:3 แนวนอน", hint: "ฉากกว้าง บรรยากาศ" },
};

const STARTER_PROMPTS: { label: string; prompt: string; style: ImageStudioStyle; aspect: ImageStudioAspect }[] = [
  {
    label: "หยดเซรั่มบนกระจก",
    prompt: "ภาพโคลสอัพหยดเซรั่มใสบนแผ่นกระจกใส แสงแดดธรรมชาติส่องผ่าน มินิมอลโทนอุ่นคลีน",
    style: "editorial-photo",
    aspect: "3:4",
  },
  {
    label: "กุหลาบกับราสป์เบอร์รี (ไดคัท)",
    prompt: "ดอกกุหลาบชมพูอ่อนคู่กับผลราสป์เบอร์รีสด มีหยดน้ำเล็กน้อย ถ่ายสตูดิโอคมชัด",
    style: "product-cutout",
    aspect: "1:1",
  },
  {
    label: "โต๊ะเครื่องแป้งยามเช้า",
    prompt: "โต๊ะเครื่องแป้งไม้สีอ่อนข้างหน้าต่าง แสงเช้านุ่ม มีกระจกกลมและผ้าขนหนูสีครีม ไม่มีคน",
    style: "mood-scene",
    aspect: "9:16",
  },
  {
    label: "สติกเกอร์ฟองสบู่",
    prompt: "ก้อนเมฆสีขาวนุ่ม ๆ คู่กับฟองสบู่ใสและขวดแป้งสีพาสเทล ลายเส้นมินิมอลน่ารัก",
    style: "cute-sticker",
    aspect: "1:1",
  },
];

/** changes creators ask for most on a product photo or a picture already made */
const EDIT_STARTERS = [
  "ตัดพื้นหลังออก ให้เป็นพื้นขาวสะอาด",
  "เปลี่ยนพื้นหลังเป็นโต๊ะหินอ่อนสีขาว แสงธรรมชาติ",
  "ลบตัวหนังสือและของรกรอบ ๆ ออก",
  "ปรับแสงให้สว่างนุ่มขึ้น สีผิวเป็นธรรมชาติ",
];

const PROVIDER_NAME: Record<ShelfImage["provider"], string> = { gemini: "Gemini", openai: "OpenAI", upload: "รูปของคุณ" };

const newId = () => `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export function AIImageStudio({
  mode = "page",
  onAttachToClip,
  remainingSlots,
  onClose,
}: {
  mode?: "page" | "modal";
  /** modal mode: adds the chosen File straight into the studio's pictures */
  onAttachToClip?: (file: File, suggestedPrompt?: string) => void;
  /** modal mode: how many picture slots remain in the studio */
  remainingSlots?: number;
  onClose?: () => void;
}) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const owner = user?.id ?? "";
  const openCheckout = useCheckout((s) => s.openCheckout);

  const [task, setTask] = useState<"draw" | "edit">("draw");
  const [prompt, setPrompt] = useState("");
  const [editText, setEditText] = useState("");
  const [style, setStyle] = useState<ImageStudioStyle>("mood-scene");
  const [aspect, setAspect] = useState<ImageStudioAspect>("1:1");
  const [provider, setProvider] = useState<ImageProvider>("gemini");
  const [ready, setReady] = useState<{ gemini: boolean; openai: boolean } | null>(null);
  const [imageCreditHint, setImageCreditHint] = useState<number | null>(null);

  const [busy, setBusy] = useState<null | { started: number }>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [gallery, setGallery] = useState<StudioImage[]>([]);
  const [kept, setKept] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attachedIds, setAttachedIds] = useState<Set<string>>(new Set());
  const [pickedForStudio, setPickedForStudio] = useState<Set<string>>(new Set());

  const abortRef = useRef<AbortController | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  /** every preview URL made here, released when the picture leaves or the studio closes */
  const urls = useRef(new Map<string, string>());
  const withUrl = (img: ShelfImage): StudioImage => {
    let u = urls.current.get(img.id);
    if (!u) {
      u = URL.createObjectURL(img.file);
      urls.current.set(img.id, u);
    }
    return { ...img, previewUrl: u };
  };

  useEffect(() => {
    const map = urls.current;
    return () => {
      abortRef.current?.abort();
      for (const u of map.values()) URL.revokeObjectURL(u);
      map.clear();
    };
  }, []);

  // pictures made earlier on this device by this account
  useEffect(() => {
    if (!owner) return;
    let live = true;
    void loadShelf(owner).then((rows) => {
      if (!live || !rows.length) return;
      setGallery((cur) => {
        const have = new Set(cur.map((g) => g.id));
        return [...cur, ...rows.filter((r) => !have.has(r.id)).map(withUrl)];
      });
    });
    return () => {
      live = false;
    };
  }, [owner]);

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
  const editing = task === "edit" && !!activeImage;

  const keep = (row: ShelfImage) => {
    const entry = withUrl(row);
    setGallery((cur) => [entry, ...cur]);
    setSelectedId(entry.id);
    if (mode === "page") setPickedForStudio((cur) => new Set(cur).add(entry.id));
    if (row.owner) void putShelf(row).then((ok) => setKept(ok));
  };

  const fail = (e: unknown) => {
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
  };

  const run = async () => {
    const words = (editing ? editText : prompt).trim();
    if (!words) {
      setError(editing ? "บอกก่อนว่าอยากแก้ภาพตรงไหน เช่น เปลี่ยนพื้นหลังเป็นสีขาว" : "พิมพ์อธิบายภาพที่อยากได้ก่อน เช่น หยดเซรั่มบนกระจกใส");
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
      const src = editing ? activeImage : null;
      const useStyle = src && src.provider !== "upload" ? src.style : style;
      const useAspect = src ? src.aspect : aspect;
      const pic = await requestPicture({
        source: provider,
        text: words,
        look: IMAGE_STUDIO_STYLES[useStyle].look,
        style: useStyle,
        aspect: useAspect,
        // a new picture gets the art director's prompt; a change is sent as the creator wrote it
        enhance: !src,
        edit: src?.file,
        signal: ctl.signal,
      });
      const built = await pictureToFile(pic, (src ? `${src.prompt} แก้` : words).slice(0, 40));
      keep({
        id: newId(),
        owner,
        file: built.file,
        prompt: words,
        enhancedPrompt: pic.enhancedPrompt,
        style: useStyle,
        aspect: useAspect,
        provider,
        transparent: !!pic.transparent || !!pic.whiteBackground || (!src && IMAGE_STUDIO_STYLES[useStyle].transparent),
        width: built.width,
        height: built.height,
        createdAt: Date.now(),
        ...(src ? { editedFrom: src.id } : {}),
      });
      if (src) setEditText("");
      void useSession.getState().refreshCredits();
    } catch (e) {
      fail(e);
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setBusy(null);
    }
  };

  const bringPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError("ใช้รูป PNG JPEG หรือ WebP");
      return;
    }
    setError(null);
    try {
      const built = await fileToStudioFile(file, file.name);
      const ratio = built.width / built.height;
      const near = [...IMAGE_STUDIO_ASPECTS]
        .map((a) => {
          const [w, h] = a.split(":").map(Number);
          return { a, d: Math.abs(w / h - ratio) };
        })
        .sort((x, y) => x.d - y.d)[0].a;
      keep({
        id: newId(),
        owner,
        file: built.file,
        prompt: file.name.replace(/\.[a-z0-9]+$/i, ""),
        style: "editorial-photo",
        aspect: near,
        provider: "upload",
        transparent: false,
        width: built.width,
        height: built.height,
        createdAt: Date.now(),
      });
      setTask("edit");
    } catch {
      setError("เปิดรูปนี้ไม่ได้ ลองรูปอื่น");
    }
  };

  const remove = (img: StudioImage) => {
    setGallery((cur) => cur.filter((g) => g.id !== img.id));
    setPickedForStudio((cur) => {
      const next = new Set(cur);
      next.delete(img.id);
      return next;
    });
    if (selectedId === img.id) setSelectedId(null);
    const u = urls.current.get(img.id);
    if (u) {
      URL.revokeObjectURL(u);
      urls.current.delete(img.id);
    }
    void dropShelf(img.id);
  };

  const downloadImage = (img: StudioImage) => {
    const a = document.createElement("a");
    a.href = img.previewUrl;
    a.download = img.file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleAttach = (img: StudioImage) => {
    if (!onAttachToClip) return;
    setAttachedIds((cur) => new Set(cur).add(img.id));
    onAttachToClip(img.file);
  };

  const sendToStudio = () => {
    const chosen = gallery.filter((g) => pickedForStudio.has(g.id));
    const list = (chosen.length ? chosen : activeImage ? [activeImage] : []).slice(0, 6);
    if (!list.length) return;
    handOver(list.map((x) => x.file));
    useIntake.getState().stagePictures(list.map((x) => ({ file: x.file, prompt: "" })));
    router.push("/studio");
  };

  const reuse = (img: StudioImage) => {
    setTask("draw");
    if (img.provider !== "upload") {
      setPrompt(img.prompt);
      setStyle(img.style);
      setProvider(img.provider);
    }
    setAspect(img.aspect);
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
  const tabClass = (on: boolean) =>
    cn(
      "h-10 rounded-full px-4 text-sm font-semibold transition-colors pointer-coarse:h-11 disabled:cursor-not-allowed disabled:opacity-40",
      on ? "bg-ink text-white" : "text-ink-2 hover:text-ink",
    );
  const chip = "rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink pointer-coarse:min-h-11";
  const field =
    "mt-2 w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-muted focus:border-ink";

  return (
    <div className={cn(modal ? "flex min-h-0 flex-col" : "mx-auto max-w-[1240px] px-4 pb-14 pt-8 sm:px-6 md:pt-10")}>
      <div className={cn("flex items-start justify-between gap-3", modal ? "border-b border-line-2 px-5 py-4" : "mb-6")}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className={cn("font-bold leading-tight tracking-[-0.01em] text-ink", modal ? "text-xl" : "text-2xl md:text-3xl")}>สร้างภาพสำหรับคลิป</h1>
            {imageCreditHint ? (
              <span className="rounded-full bg-n-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-2">ราว {imageCreditHint} เครดิตต่อภาพ</span>
            ) : null}
          </div>
          <p className="mt-1 max-w-[66ch] text-sm text-ink-2">
            วาดภาพประกอบ ภาพบรรยากาศ หรือภาพไดคัท แก้ภาพที่ได้ต่อจนถูกใจ หรืออัปโหลดรูปสินค้ามาแต่งให้สะอาด แล้วดาวน์โหลดหรือใส่เข้าคลิปได้เลย
          </p>
        </div>
        {modal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-n-100 hover:text-ink"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className={cn("grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]", modal && "min-h-0 overflow-y-auto px-5 py-5")}>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-n-100 p-1" role="radiogroup" aria-label="จะทำอะไรกับภาพ">
              <button type="button" role="radio" aria-checked={task === "draw"} onClick={() => setTask("draw")} className={tabClass(task === "draw")}>
                วาดภาพใหม่
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={task === "edit"}
                disabled={!activeImage}
                onClick={() => setTask("edit")}
                className={tabClass(task === "edit")}
              >
                แก้ภาพที่เลือก
              </button>
            </div>
            <Button size="sm" variant="line" onClick={() => uploadRef.current?.click()}>
              <Upload size={15} />
              อัปโหลดรูปมาแก้
            </Button>
            <input
              ref={uploadRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                void bringPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          {editing ? (
            <div>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activeImage.previewUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover" />
                <p className="min-w-0 text-sm text-ink-2">แก้จากภาพนี้ ภาพเดิมยังอยู่ และจะได้ภาพใหม่เพิ่มอีกหนึ่งภาพ</p>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <label htmlFor="ai-studio-edit" className="text-sm font-semibold text-ink">
                  อยากแก้ตรงไหน
                </label>
                <span className="text-xs tabular-nums text-muted">{editText.length}/300</span>
              </div>
              <textarea
                id="ai-studio-edit"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) void run();
                }}
                rows={3}
                maxLength={300}
                placeholder="เช่น เปลี่ยนพื้นหลังเป็นสีชมพูอ่อน หรือ ลบโลโก้มุมขวาออก"
                className={field}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EDIT_STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setEditText(s);
                      setError(null);
                    }}
                    className={chip}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ai-studio-prompt" className="text-sm font-semibold text-ink">
                    อธิบายภาพที่อยากได้ (ไทยหรืออังกฤษ)
                  </label>
                  <span className="text-xs tabular-nums text-muted">{prompt.length}/400</span>
                </div>
                <textarea
                  id="ai-studio-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) void run();
                  }}
                  rows={3}
                  maxLength={400}
                  placeholder="เช่น หยดเซรั่มใสบนกระจก แสงเช้านุ่ม หรือ ผลราสป์เบอร์รีสดกับดอกกุหลาบชมพู"
                  className={field}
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
                      className={chip}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-ink">สไตล์ภาพ</p>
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

              <div>
                <p className="text-xs font-semibold text-ink-2">สัดส่วนภาพ</p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="สัดส่วนภาพ">
                  {IMAGE_STUDIO_ASPECTS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      role="radio"
                      aria-checked={aspect === a}
                      onClick={() => setAspect(a)}
                      className={cn(
                        "rounded-xl border px-2.5 py-2 text-left text-xs transition-colors",
                        aspect === a ? "border-ink bg-ink font-semibold text-white" : "border-line bg-white text-ink hover:border-n-400",
                      )}
                    >
                      <span className="block font-semibold">{ASPECT_LABELS[a].label}</span>
                      <span className={cn("block text-xs", aspect === a ? "text-n-300" : "text-muted")}>{ASPECT_LABELS[a].hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div>
            <p className="text-xs font-semibold text-ink-2">ใช้ AI ตัวไหน</p>
            <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="AI ที่ใช้สร้างภาพ">
              {(
                [
                  { id: "gemini" as const, label: "Gemini", desc: "เร็ว สมจริง ทำพื้นหลังโปร่งได้" },
                  { id: "openai" as const, label: "OpenAI", desc: "รายละเอียดแน่น คุมองค์ประกอบได้ดี" },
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
                    <span className="block text-sm font-semibold">{m.label}</span>
                    <span className={cn("block text-xs", active ? "text-n-300" : "text-muted")}>{disabled ? "ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์" : m.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {busy ? (
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-n-50 px-4 py-3 text-sm" role="status">
                <Loader2 size={18} className="shrink-0 animate-spin text-ink motion-reduce:animate-none" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{editing ? "กำลังแก้ภาพ" : "กำลังวาดภาพ"}</p>
                  <p className="text-xs tabular-nums text-ink-2">ผ่านไป {elapsedSec} วินาที</p>
                </div>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink-2 hover:text-ink pointer-coarse:min-h-11"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <Button size="lg" onClick={() => void run()} disabled={noProvider} className="w-full justify-center">
                {editing ? <PenLine size={17} /> : <ImagePlus size={17} />}
                {editing ? "แก้ภาพนี้" : gallery.length > 0 ? "วาดภาพใหม่อีกภาพ" : "วาดภาพ"}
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

            {user && <p className="text-xs text-muted">คุณมี {user.credits.toLocaleString("th-TH")} เครดิต คิดเครดิตเฉพาะภาพที่สร้างสำเร็จ</p>}
            {!kept && <p className="text-xs text-muted">เบราว์เซอร์นี้เก็บภาพไว้ให้ไม่ได้ ดาวน์โหลดภาพที่ชอบไว้ก่อนปิดหน้า</p>}
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-line bg-n-50/60 p-4 sm:p-5">
          {activeImage ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">ภาพของคุณ ({gallery.length})</p>
                <p className="text-xs text-muted">
                  {activeImage.provider === "upload"
                    ? "รูปที่อัปโหลด"
                    : `${IMAGE_STUDIO_STYLES[activeImage.style].label} สัดส่วน ${activeImage.aspect} จาก ${PROVIDER_NAME[activeImage.provider]}`}
                </p>
              </div>

              <div
                className={cn(
                  "mt-3 flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-line-2 bg-white p-3",
                  activeImage.transparent && "bg-[conic-gradient(var(--n-100)_25%,white_0_50%,var(--n-100)_0_75%,white_0)] bg-[length:18px_18px]",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activeImage.previewUrl} alt={activeImage.prompt} className="max-h-[400px] w-auto rounded-lg object-contain shadow-sm" />
              </div>

              <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-2">
                {activeImage.editedFrom ? "แก้ตามคำสั่ง: " : activeImage.provider === "upload" ? "ไฟล์: " : "คำสั่ง: "}
                {activeImage.prompt}
              </p>
              {activeImage.enhancedPrompt && activeImage.enhancedPrompt !== activeImage.prompt && !activeImage.editedFrom && (
                <details className="mt-1 text-xs text-muted">
                  <summary className="cursor-pointer select-none py-1 hover:text-ink pointer-coarse:py-3">ดูคำที่ส่งให้ AI วาดจริง</summary>
                  <p className="mt-1 whitespace-pre-line leading-relaxed">{activeImage.enhancedPrompt}</p>
                </details>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {modal && onAttachToClip && (
                  <Button
                    size="md"
                    disabled={remainingSlots !== undefined && remainingSlots <= 0 && !attachedIds.has(activeImage.id)}
                    onClick={() => handleAttach(activeImage)}
                  >
                    {attachedIds.has(activeImage.id) ? <Check size={16} /> : <ImagePlus size={16} />}
                    {attachedIds.has(activeImage.id) ? "ใส่เข้าคลิปแล้ว" : "ใช้รูปนี้ในคลิป"}
                  </Button>
                )}
                <Button size="md" variant="line" onClick={() => setTask("edit")} disabled={task === "edit"}>
                  <PenLine size={16} />
                  แก้ภาพนี้
                </Button>
                <Button size="md" variant="line" onClick={() => downloadImage(activeImage)}>
                  <Download size={16} />
                  ดาวน์โหลด
                </Button>
                {activeImage.provider !== "upload" && !activeImage.editedFrom && (
                  <Button size="md" variant="quiet" onClick={() => reuse(activeImage)}>
                    <RefreshCw size={15} />
                    ใช้คำสั่งนี้อีกครั้ง
                  </Button>
                )}
                <Button size="md" variant="quiet" onClick={() => remove(activeImage)}>
                  <Trash2 size={15} />
                  ลบภาพนี้
                </Button>
              </div>

              {gallery.length > 1 && (
                <div className="mt-5 border-t border-line-2 pt-4">
                  <p className="text-xs font-medium text-ink-2">
                    {mode === "page" ? "แตะภาพเพื่อดู ติ๊กมุมขวาบนเพื่อเลือกส่งไปตัดคลิปพร้อมกัน" : "แตะภาพเพื่อดูหรือเลือกใส่คลิป"}
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {gallery.map((g) => {
                      const isCur = g.id === activeImage.id;
                      const isPicked = mode === "page" ? pickedForStudio.has(g.id) : attachedIds.has(g.id);
                      return (
                        <div key={g.id} className="relative">
                          <button
                            type="button"
                            onClick={() => setSelectedId(g.id)}
                            aria-label={`ดูภาพ ${g.prompt}`}
                            aria-pressed={isCur}
                            className={cn(
                              "block aspect-square w-full overflow-hidden rounded-xl border bg-white transition-[border-color,box-shadow]",
                              isCur ? "border-ink ring-2 ring-ink/20" : "border-line hover:border-n-400",
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={g.previewUrl} alt="" className="h-full w-full object-cover" />
                          </button>
                          {mode === "page" ? (
                            <button
                              type="button"
                              onClick={() => togglePick(g.id)}
                              aria-label={isPicked ? "เอาออกจากการส่งไปตัดคลิป" : "เลือกส่งไปตัดคลิป"}
                              aria-pressed={isPicked}
                              className="absolute right-0 top-0 grid h-9 w-9 place-items-center pointer-coarse:h-11 pointer-coarse:w-11"
                            >
                              <span
                                className={cn(
                                  "grid h-6 w-6 place-items-center rounded-full border text-white transition-colors",
                                  isPicked ? "border-ink bg-ink" : "border-line bg-white text-transparent",
                                )}
                              >
                                <Check size={13} strokeWidth={3} />
                              </span>
                            </button>
                          ) : isPicked ? (
                            <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-good text-white">
                              <Check size={13} strokeWidth={3} />
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {mode === "page" && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
                  <p className="text-sm text-ink-2">
                    เลือกไว้ <b className="font-semibold text-ink">{Math.min(6, pickedForStudio.size || 1)}</b> รูป ส่งไปใช้ในคลิปได้ครั้งละไม่เกิน 6 รูป
                  </p>
                  <Button size="sm" onClick={sendToStudio}>
                    นำไปตัดคลิป
                    <ArrowRight size={15} />
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="flex min-h-[340px] flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-ink shadow-sm ring-1 ring-line">
                <ImagePlus size={20} />
              </span>
              <p className="mt-4 text-base font-semibold text-ink">ยังไม่มีภาพ</p>
              <p className="mt-1 max-w-[38ch] text-sm leading-relaxed text-ink-2">
                พิมพ์บอกภาพที่อยากได้แล้วกดวาดภาพ หรืออัปโหลดรูปสินค้ามาแต่ง ภาพที่ได้จะเก็บไว้ในเครื่องนี้ กลับมาเปิดใหม่ก็ยังอยู่
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
