"use client";

/**
 * The image studio: draw a picture for a clip with Gemini or OpenAI, change a picture already made
 * (or the creator's own photo, such as a product shot), then download it or put it in the clip.
 * Pictures are kept on this device per account, so a refresh does not lose what was paid for. One that was
 * still being drawn when the page was closed is finished the next time the studio opens (held-tools.ts).
 *
 * Two places use it:
 * - `mode="page"`  (/images): pick pictures and send them to the studio
 * - `mode="modal"` (the studio composer): one tap adds the picture to the clip's pictures
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import {
  IMAGE_STUDIO_ASPECTS,
  IMAGE_STUDIO_STYLES,
  type ImageProvider,
  type ImageStudioAspect,
  type ImageStudioStyle,
} from "@/lib/ai/contracts";
import { heldTool } from "@/lib/ai/held-tools";
import { fileToStudioFile, pictureBody, pictureToFile, requestPicture, type PictureBody } from "@/lib/ai/images";
import { aiStatus } from "@/lib/api/ai";
import { useSession } from "@/lib/api/session";
import { useCheckout } from "@/lib/billing/checkout-store";
import { handOver, useIntake } from "@/lib/studio/intake";
import { dropShelf, loadShelf, putShelf, type ShelfImage } from "@/lib/studio/image-shelf";
import { MayClose, ToolStopped } from "@/components/ai/HeldTool";
import { Button } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { Page, PageHead } from "@/components/ui/PageHead";
import { chipClass, Options, Segmented } from "@/components/ui/Pick";
import { SaveBar } from "@/components/ui/SaveBar";
import { areaClass, Empty } from "@/components/workspace/form";
import { cn } from "@/lib/util/format";
import { Spinner } from "@/components/ui/Spinner";
import { useUndo } from "@/components/ui/Toast";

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

export const IMAGE_STUDIO_TITLE = "สร้างภาพสำหรับคลิป";
export const IMAGE_STUDIO_SUB = "วาดภาพประกอบ ภาพบรรยากาศ หรือภาพไดคัท แก้ภาพที่ได้ต่อจนถูกใจ หรืออัปโหลดรูปสินค้ามาแต่งให้สะอาด แล้วดาวน์โหลดหรือใส่เข้าคลิปได้เลย";

const PROVIDER_NAME: Record<ShelfImage["provider"], string> = { gemini: "Gemini", openai: "OpenAI", upload: "รูปของคุณ" };

/** one picture as it was asked for */
interface Drawing {
  owner: string;
  words: string;
  name: string;
  style: ImageStudioStyle;
  aspect: ImageStudioAspect;
  provider: ImageProvider;
  editedFrom?: string;
  body: PictureBody;
}
/** draws it and puts it on the shelf, whether or not the studio is open */
const drawings = heldTool<Drawing, { row: ShelfImage; kept: boolean }>("picture", async (d, t) => {
  const pic = await requestPicture(d.body, t);
  const built = await pictureToFile(pic, d.name);
  const row: ShelfImage = {
    id: `img_${t.id}`,
    owner: d.owner,
    file: built.file,
    prompt: d.words,
    enhancedPrompt: pic.enhancedPrompt,
    style: d.style,
    aspect: d.aspect,
    provider: d.provider,
    transparent: !!pic.transparent || !!pic.whiteBackground || (!d.editedFrom && IMAGE_STUDIO_STYLES[d.style].transparent),
    width: built.width,
    height: built.height,
    createdAt: Date.now(),
    ...(d.editedFrom ? { editedFrom: d.editedFrom } : {}),
  };
  return { row, kept: !d.owner || (await putShelf(row)) };
});

const newId = () => `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export function AIImageStudio({
  mode = "page",
  onAttachToClip,
  remainingSlots,
}: {
  mode?: "page" | "modal";
  /** modal mode: adds the chosen File straight into the studio's pictures */
  onAttachToClip?: (file: File, suggestedPrompt?: string) => void;
  /** modal mode: how many picture slots remain in the studio */
  remainingSlots?: number;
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

  const going = drawings.useGoing();
  const stopped = drawings.useStopped();
  /** the picture to change is being made ready to send */
  const [preparing, setPreparing] = useState(false);
  const busy = !!going || preparing;
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<StudioImage[]>([]);
  const [kept, setKept] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attachedIds, setAttachedIds] = useState<Set<string>>(new Set());
  const [pickedForStudio, setPickedForStudio] = useState<Set<string>>(new Set());

  const uploadRef = useRef<HTMLInputElement>(null);
  const shelfRef = useRef<HTMLElement>(null);
  const { offer } = useUndo();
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

  // a picture that was being drawn when the page was closed
  useEffect(() => {
    if (owner) void drawings.open();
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
  const elapsedSec = going ? Math.max(0, Math.round((now - going.since) / 1000)) : 0;
  const noProvider = ready !== null && !ready.gemini && !ready.openai;
  const editing = task === "edit" && !!activeImage;

  const show = (row: ShelfImage) => {
    const entry = withUrl(row);
    setGallery((cur) => [entry, ...cur.filter((g) => g.id !== entry.id)]);
    setSelectedId(entry.id);
    if (mode === "page") setPickedForStudio((cur) => new Set(cur).add(entry.id));
  };

  // a picture is finished: it is on the shelf already, so show it
  drawings.useResult(({ row, kept }) => {
    show(row);
    setKept(kept);
    if (row.editedFrom) setEditText("");
    // in one column the picture lands below the form: go and show it
    if (mode === "page" && window.matchMedia("(width < 56rem)").matches) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => shelfRef.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" }));
    }
  });

  const run = async () => {
    const words = (editing ? editText : prompt).trim();
    if (!words) {
      setError(editing ? "บอกก่อนว่าอยากแก้ภาพตรงไหน เช่น เปลี่ยนพื้นหลังเป็นสีขาว" : "พิมพ์อธิบายภาพที่อยากได้ก่อน เช่น หยดเซรั่มบนกระจกใส");
      return;
    }
    setError(null);
    setNow(Date.now());
    const src = editing ? activeImage : null;
    const useStyle = src && src.provider !== "upload" ? src.style : style;
    const useAspect = src ? src.aspect : aspect;
    let body: PictureBody;
    setPreparing(true);
    try {
      body = await pictureBody({
        source: provider,
        text: words,
        look: IMAGE_STUDIO_STYLES[useStyle].look,
        style: useStyle,
        aspect: useAspect,
        // a new picture gets the art director's prompt; a change is sent as the creator wrote it
        enhance: !src,
        edit: src?.file,
      });
    } catch {
      setError("เปิดรูปนี้ไม่ได้ ลองรูปอื่น");
      return;
    } finally {
      setPreparing(false);
    }
    const trouble = await drawings.begin({
      owner,
      words,
      name: (src ? `${src.prompt} แก้` : words).slice(0, 40),
      style: useStyle,
      aspect: useAspect,
      provider,
      ...(src ? { editedFrom: src.id } : {}),
      body,
    });
    if (trouble === "credits") openCheckout({ kind: "credits", sub: "เติมเครดิตเพื่อสร้างภาพด้วย AI", onSuccess: () => void drawings.again() });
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
      const row: ShelfImage = {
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
      };
      show(row);
      if (owner) setKept(await putShelf(row));
      setTask("edit");
    } catch {
      setError("เปิดรูปนี้ไม่ได้ ลองรูปอื่น");
    }
  };

  const remove = (img: StudioImage) => {
    const at = gallery.indexOf(img);
    const picked = pickedForStudio.has(img.id);
    setGallery((cur) => cur.filter((g) => g.id !== img.id));
    setPickedForStudio((cur) => {
      const next = new Set(cur);
      next.delete(img.id);
      return next;
    });
    if (selectedId === img.id) setSelectedId(null);
    offer("ลบภาพแล้ว", {
      commit: async () => {
        const u = urls.current.get(img.id);
        if (u) {
          URL.revokeObjectURL(u);
          urls.current.delete(img.id);
        }
        await dropShelf(img.id);
      },
      back: () => {
        setGallery((cur) => [...cur.slice(0, at), img, ...cur.slice(at)]);
        if (picked) setPickedForStudio((cur) => new Set(cur).add(img.id));
        setSelectedId(img.id);
      },
    });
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
  const small = "!min-h-9 !px-3 pointer-coarse:!min-h-11";

  const form = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<"draw" | "edit">
          label="จะทำอะไรกับภาพ"
          value={task}
          // there is nothing to change until a picture is here
          onChange={(v) => (v === "draw" || activeImage) && setTask(v)}
          className="max-sm:w-full [&>button]:!px-4"
          options={[
            ["draw", "วาดภาพใหม่"],
            [
              "edit",
              <span key="e" className={activeImage ? undefined : "opacity-45"}>
                แก้ภาพที่เลือก
              </span>,
            ],
          ]}
        />
        <Button variant="line" onClick={() => uploadRef.current?.click()} className="max-sm:w-full">
          <Duo name="upload" size={20} />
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
        <div className="mt-5">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={activeImage.previewUrl} alt="" className="size-14 shrink-0 rounded-xl bg-n-100 object-cover" />
            <p className="min-w-0 text-sm text-ink-2">แก้จากภาพนี้ ภาพเดิมยังอยู่ และจะได้ภาพใหม่เพิ่มอีกหนึ่งภาพ</p>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <label htmlFor="ai-studio-edit" className="text-sm font-medium">
              อยากแก้ตรงไหน
            </label>
            <span className="tnum text-xs text-muted">{editText.length}/300</span>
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
            className={cn(areaClass, "mt-1.5 block resize-none")}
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
                className={chipClass(false, cn(small, "!whitespace-normal text-left"))}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="mt-5 flex items-baseline justify-between gap-2">
            <label htmlFor="ai-studio-prompt" className="text-sm font-medium">
              อธิบายภาพที่อยากได้ (ไทยหรืออังกฤษ)
            </label>
            <span className="tnum text-xs text-muted">{prompt.length}/400</span>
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
            className={cn(areaClass, "mt-1.5 block resize-none")}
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
                className={chipClass(false, small)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <p className="mb-2 mt-5 text-sm font-medium">สไตล์ภาพ</p>
          <Options<ImageStudioStyle> label="สไตล์ภาพ" value={style} onChange={setStyle} className="!gap-2.5" options={STYLE_KEYS.map((k) => ({ key: k, title: IMAGE_STUDIO_STYLES[k].label, text: IMAGE_STUDIO_STYLES[k].desc }))} />

          <p className="mb-2 mt-5 text-sm font-medium">สัดส่วนภาพ</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="radiogroup" aria-label="สัดส่วนภาพ">
            {IMAGE_STUDIO_ASPECTS.map((a) => {
              const on = aspect === a;
              return (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setAspect(a)}
                  className={cn("flex flex-col items-center rounded-2xl border-[1.5px] bg-white px-2 pb-3 pt-3.5 text-center transition-[border-color,box-shadow]", on ? "border-ink" : "border-line shadow-note hover:border-n-300")}
                >
                  {/* the shape itself, drawn to scale */}
                  <span aria-hidden className="grid h-11 place-items-center">
                    <span className={cn("block rounded-[5px]", on ? "bg-ink" : "bg-n-300")} style={{ aspectRatio: a.replace(":", "/"), [a === "4:3" ? "width" : "height"]: a === "1:1" ? 32 : 40 }} />
                  </span>
                  <span className="mt-2 block text-sm font-medium">{ASPECT_LABELS[a].label}</span>
                  <span className="mt-0.5 block text-xs text-ink-2">{ASPECT_LABELS[a].hint}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <p className="mb-2 mt-5 text-sm font-medium">ใช้ AI ตัวไหน</p>
      <Options<ImageProvider>
        label="AI ที่ใช้สร้างภาพ"
        value={provider}
        onChange={setProvider}
        className="!gap-2.5"
        options={(
          [
            { id: "gemini", label: "Gemini", desc: "เร็ว สมจริง ทำพื้นหลังโปร่งได้" },
            { id: "openai", label: "OpenAI", desc: "รายละเอียดแน่น คุมองค์ประกอบได้ดี" },
          ] as const
        ).map((m) => {
          const disabled = ready !== null && !ready[m.id];
          return { key: m.id, title: m.label, text: disabled ? "ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์" : m.desc, disabled };
        })}
      />
    </>
  );

  // the button stays in reach while the form is on screen
  const go = (
    <SaveBar className="mt-4 sm:!rounded-3xl sm:!pl-3">
      {error && (
        <p role="alert" className="w-full rounded-2xl bg-bad-tint px-4 py-3 text-sm text-bad">
          {error}
        </p>
      )}
      {stopped && !busy && <ToolStopped stopped={stopped} asked={stopped.ask.words} onAgain={() => void drawings.again()} onLeave={() => drawings.giveUp()} />}
      {busy ? (
        <div className="flex min-h-12 w-full items-center gap-3 pl-2" role="status">
          <Spinner size={20} className="text-ink" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{going?.resumed ? "กำลังทำภาพที่ค้างไว้ต่อ" : (going ? going.ask.editedFrom : editing) ? "กำลังแก้ภาพ" : "กำลังวาดภาพ"}</p>
            {going?.resumed && <p className="truncate text-sm text-ink-2">{going.ask.words}</p>}
            <p className="tnum text-sm text-ink-2">ผ่านไป {elapsedSec} วินาที</p>
            {going?.kept && <MayClose what="ภาพ" />}
          </div>
          {going && (
            <Button size="sm" variant="line" onClick={() => drawings.giveUp()}>
              ยกเลิก
            </Button>
          )}
        </div>
      ) : (
        <>
          {imageCreditHint ? <p className="tnum flex-1 whitespace-nowrap pl-2 text-sm text-ink-2">ราว {imageCreditHint} เครดิตต่อภาพ</p> : null}
          <Button size="lg" onClick={() => void run()} disabled={noProvider} className={cn("grow max-sm:!px-4", !!imageCreditHint && "sm:grow-0")}>
            {editing ? "แก้ภาพนี้" : gallery.length > 0 ? "วาดภาพใหม่อีกภาพ" : "วาดภาพ"}
          </Button>
        </>
      )}
    </SaveBar>
  );
  const notes = (user || !kept) && (
    <div className="mt-3 grid gap-1 px-2 text-sm text-ink-2">
      {user && <p>คุณมี {user.credits.toLocaleString("th-TH")} เครดิต คิดเครดิตเฉพาะภาพที่สร้างสำเร็จ</p>}
      {!kept && <p>เบราว์เซอร์นี้เก็บภาพไว้ให้ไม่ได้ ดาวน์โหลดภาพที่ชอบไว้ก่อนปิดหน้า</p>}
    </div>
  );

  const shelf = activeImage ? (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl font-semibold">
          ภาพของคุณ <span className="tnum font-medium text-ink-2">{gallery.length}</span>
        </h2>
        <p className="text-sm text-ink-2">
          {activeImage.provider === "upload" ? "รูปที่อัปโหลด" : `${IMAGE_STUDIO_STYLES[activeImage.style].label} สัดส่วน ${activeImage.aspect} จาก ${PROVIDER_NAME[activeImage.provider]}`}
        </p>
      </div>

      <div
        className={cn(
          "mt-4 flex min-h-[300px] items-center justify-center overflow-hidden rounded-2xl bg-n-100 p-3 sm:p-4",
          // a picture without a background stands on the usual squares
          activeImage.transparent && "bg-[conic-gradient(var(--n-100)_25%,white_0_50%,var(--n-100)_0_75%,white_0)] bg-[length:18px_18px] shadow-[inset_0_0_0_1px_var(--line)]",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={activeImage.previewUrl} alt={activeImage.prompt} className={cn("max-h-[min(460px,56dvh)] w-auto rounded-xl object-contain", !activeImage.transparent && "shadow-object")} />
      </div>

      <p className="mt-3 line-clamp-2 text-sm text-ink-2">
        {activeImage.editedFrom ? "แก้ตามคำสั่ง: " : activeImage.provider === "upload" ? "ไฟล์: " : "คำสั่ง: "}
        {activeImage.prompt}
      </p>
      {activeImage.enhancedPrompt && activeImage.enhancedPrompt !== activeImage.prompt && !activeImage.editedFrom && (
        <details className="text-sm text-ink-2">
          <summary className="flex min-h-11 cursor-pointer select-none items-center hover:text-ink">ดูคำที่ส่งให้ AI วาดจริง</summary>
          <p className="whitespace-pre-line rounded-2xl bg-n-100 px-4 py-3">{activeImage.enhancedPrompt}</p>
        </details>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {modal && onAttachToClip && (
          <Button variant="sky" disabled={remainingSlots !== undefined && remainingSlots <= 0 && !attachedIds.has(activeImage.id)} onClick={() => handleAttach(activeImage)} className="max-sm:w-full">
            {attachedIds.has(activeImage.id) && <Check size={17} aria-hidden />}
            {attachedIds.has(activeImage.id) ? "ใส่เข้าคลิปแล้ว" : "ใช้รูปนี้ในคลิป"}
          </Button>
        )}
        <Button variant="line" onClick={() => downloadImage(activeImage)}>
          <Duo name="download" size={20} />
          ดาวน์โหลด
        </Button>
        <Button variant="line" onClick={() => setTask("edit")} disabled={task === "edit"}>
          <Duo name="pen" size={20} />
          แก้ภาพนี้
        </Button>
        {activeImage.provider !== "upload" && !activeImage.editedFrom && (
          <Button variant="quiet" onClick={() => reuse(activeImage)}>
            ใช้คำสั่งนี้อีกครั้ง
          </Button>
        )}
        <Button variant="quiet" onClick={() => remove(activeImage)}>
          ลบภาพนี้
        </Button>
      </div>

      {gallery.length > 1 && (
        <div className="mt-5 border-t border-line-2 pt-4">
          <p className="text-sm text-ink-2">{mode === "page" ? "แตะภาพเพื่อดู ติ๊กมุมขวาบนเพื่อเลือกส่งไปตัดคลิปพร้อมกัน" : "แตะภาพเพื่อดูหรือเลือกใส่คลิป"}</p>
          <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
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
                    className={cn("block aspect-square w-full overflow-hidden rounded-xl bg-n-100 transition-shadow", isCur ? "shadow-[0_0_0_2px_var(--n-0),0_0_0_4px_var(--ink)]" : "hover:shadow-[0_0_0_2px_var(--n-300)]")}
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
                      className="absolute right-0 top-0 grid size-9 place-items-center pointer-coarse:size-11"
                    >
                      <span className={cn("grid size-6 place-items-center rounded-full shadow-note transition-colors", isPicked ? "bg-ink text-white" : "bg-white text-transparent")}>
                        <Check size={13} strokeWidth={3} aria-hidden />
                      </span>
                    </button>
                  ) : isPicked ? (
                    <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-good text-white">
                      <Check size={13} strokeWidth={3} aria-hidden />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode === "page" && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl bg-note-sky p-4 text-note-ink sm:pl-5">
          <p className="min-w-0 flex-1 basis-60 text-sm">
            เลือกไว้ <b className="font-semibold">{Math.min(6, pickedForStudio.size || 1)}</b> รูป ส่งไปใช้ในคลิปได้ครั้งละไม่เกิน 6 รูป
          </p>
          <Button variant="line" onClick={sendToStudio} className="[--raise:var(--n-0)] max-sm:w-full">
            นำไปตัดคลิป
          </Button>
        </div>
      )}
    </>
  ) : (
    <div className="grid min-h-[340px] place-items-center">
      <Empty plain icon="image" title="ยังไม่มีภาพ">
        พิมพ์บอกภาพที่อยากได้แล้วกดวาดภาพ หรืออัปโหลดรูปสินค้ามาแต่ง ภาพที่ได้จะเก็บไว้ในเครื่องนี้ กลับมาเปิดใหม่ก็ยังอยู่
      </Empty>
    </div>
  );

  if (modal)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 pt-2 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div>
          {form}
          {go}
          {notes}
        </div>
        <div className="max-lg:border-t max-lg:border-line-2 max-lg:pt-6 lg:border-l lg:border-line-2 lg:pl-8">{shelf}</div>
      </div>
    );
  return (
    <Page>
      <PageHead title={IMAGE_STUDIO_TITLE} sub={IMAGE_STUDIO_SUB} className="px-1 sm:px-2" />
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
        <div>
          <section aria-label="ภาพที่อยากได้" className="card">
            {form}
          </section>
          {go}
          {notes}
        </div>
        <section ref={shelfRef} aria-label="ภาพที่ได้" className="card scroll-mt-24 self-start lg:sticky lg:top-28 low:static">
          {shelf}
        </section>
      </div>
    </Page>
  );
}
