"use client";

import { useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Captions,
  Clapperboard,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Music2,
  Palette,
  Play,
  Plus,
  Smile,
  Sparkles,
  TriangleAlert,
  Type,
  Upload,
  Wand2,
  Frame,
  Loader2,
} from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { ASPECT_SIZES, type AspectRatio, type EffectKind, type TransitionType } from "@/lib/editor/types";
import { EFFECT_LABELS, FILTER_PRESETS, STICKER_SET, TEXT_PRESETS, TRANSITION_LABELS } from "@/lib/editor/presets";
import { MUSIC_LIBRARY, SFX_LIBRARY, type LibraryItem } from "@/lib/library/catalog";
import { previewSound } from "@/lib/editor/playback";
import { FONT_FAMILIES } from "./fonts-client";
import {
  addAssetToTimeline,
  addEffect,
  addLibraryItem,
  addSticker,
  addText,
  applyFilter,
  applyTransition,
  importFiles,
} from "./actions";
import { cx, fmtTime } from "./ui";
import { AIImageTab } from "./AIImageTab";

type Tab = "media" | "ai-image" | "text" | "captions" | "audio" | "sfx" | "stickers" | "effects" | "transitions" | "filters" | "canvas";

const TABS: { id: Tab; label: string; icon: typeof Film }[] = [
  { id: "media", label: "สื่อ", icon: Film },
  { id: "ai-image", label: "ภาพ AI", icon: ImagePlus },
  { id: "text", label: "ข้อความ", icon: Type },
  { id: "captions", label: "ซับ", icon: Captions },
  { id: "audio", label: "เพลง", icon: Music2 },
  { id: "sfx", label: "เสียง FX", icon: AudioLines },
  { id: "stickers", label: "สติกเกอร์", icon: Smile },
  { id: "effects", label: "เอฟเฟกต์", icon: Sparkles },
  { id: "transitions", label: "ทรานสิชัน", icon: Clapperboard },
  { id: "filters", label: "ฟิลเตอร์", icon: Palette },
  { id: "canvas", label: "ขนาด", icon: Frame },
];

export function SidePanel({ onOpenAI }: { onOpenAI?: () => void } = {}) {
  const [tab, setTab] = useState<Tab>("media");
  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <nav
        className="ed-scroll flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-ed-line bg-ed-panel px-2 py-1.5 lg:w-16 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-0 lg:py-2"
        aria-label="เครื่องมือ"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cx(
              "flex shrink-0 flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[10px] transition lg:w-14 lg:gap-1 lg:px-0 lg:py-2",
              tab === t.id ? "bg-white/10 text-ed-accent" : "text-ed-muted hover:bg-white/5 hover:text-ed-text",
            )}
          >
            <t.icon size={17} className="lg:h-[18px] lg:w-[18px]" />
            <span className="whitespace-nowrap">{t.label}</span>
          </button>
        ))}
      </nav>
      <div className="ed-scroll min-h-0 min-w-0 flex-1 overflow-y-auto bg-ed-panel lg:w-72 lg:flex-none">
        {tab === "media" && <MediaTab />}
        {tab === "ai-image" && <AIImageTab />}
        {tab === "text" && <TextTab />}
        {tab === "captions" && <CaptionsTab onOpenAI={onOpenAI} />}
        {tab === "audio" && <LibraryTab items={MUSIC_LIBRARY} title="เพลงประกอบ (ใช้เชิงพาณิชย์ได้)" />}
        {tab === "sfx" && <LibraryTab items={SFX_LIBRARY} title="เสียงเอฟเฟกต์" />}
        {tab === "stickers" && <StickersTab />}
        {tab === "effects" && <EffectsTab />}
        {tab === "transitions" && <TransitionsTab />}
        {tab === "filters" && <FiltersTab />}
        {tab === "canvas" && <CanvasTab />}
      </div>
    </div>
  );
}

function PanelTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="px-4 pb-2 pt-4">
      <h2 className="text-sm font-semibold">{children}</h2>
      {hint && <p className="mt-0.5 text-[11px] leading-relaxed text-ed-muted">{hint}</p>}
    </div>
  );
}

function MediaTab() {
  const allAssets = useEditor((s) => s.project.assets);
  const assets = useMemo(() => allAssets.filter((a) => a.source === "upload"), [allAssets]);
  const signals = useEditor((s) => s.signals);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string[]>([]);
  const [over, setOver] = useState(false);

  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setErr(await importFiles(files));
    setBusy(false);
  };

  return (
    <div>
      <PanelTitle hint="วิดีโอ เสียง หรือรูป · แนะนำแนวตั้ง 9:16 · ไฟล์อยู่ในเครื่องคุณ">คลังสื่อ</PanelTitle>
      <div className="px-4">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void handle(e.dataTransfer.files);
          }}
          className={cx(
            "flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-xs transition",
            over ? "border-ed-accent bg-ed-accent/10" : "border-ed-line hover:border-white/30",
          )}
        >
          {busy ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}
          <span className="font-medium">{busy ? "กำลังนำเข้า…" : "นำเข้า / ลากไฟล์มาวาง"}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*"
          className="hidden"
          onChange={(e) => {
            void handle(e.target.files);
            e.target.value = "";
          }}
        />
        {err.map((m) => (
          <p key={m} className="mt-2 text-[11px] text-rose-300">
            {m}
          </p>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 p-4">
        {assets.map((a) => {
          const sig = signals[a.id];
          const audioIssue =
            a.kind === "video"
              ? a.hasAudio === false
                ? "no-audio"
                : sig && sig !== "pending"
                  ? sig.audioIssue
                  : undefined
              : undefined;
          const peakDb = sig && sig !== "pending" ? sig.peakDb : undefined;
          return (
            <div
              key={a.id}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("application/x-edity-asset", a.id)}
              className="group relative overflow-hidden rounded-lg bg-ed-panel-2 ring-1 ring-ed-line"
            >
              <div className="grid aspect-square place-items-center bg-black/40">
                {a.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.thumbnail} alt="" className="h-full w-full object-cover" />
                ) : a.kind === "audio" ? (
                  <AudioLines size={22} className="text-ed-muted" />
                ) : (
                  <ImageIcon size={22} className="text-ed-muted" />
                )}
              </div>
              <div className="flex items-center justify-between gap-1 px-1.5 py-1 text-[10px] text-ed-muted">
                <span className="truncate">{a.name}</span>
                {a.duration > 0 && <span className="shrink-0 tabular-nums">{fmtTime(a.duration)}</span>}
              </div>
              {sig === "pending" && (
                <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[9px]">วิเคราะห์เสียง…</span>
              )}
              {audioIssue && (
                <span
                  title={
                    audioIssue === "no-audio"
                      ? "ไฟล์ต้นฉบับนี้ไม่มีเสียงหรือเสียงเงียบสนิท กรุณาตรวจสอบไฟล์"
                      : `เสียงต้นฉบับเบาผิดปกติ (พีค ${peakDb ?? "?"} dBFS) แนะนำให้ตรวจสอบไฟล์ต้นฉบับ`
                  }
                  className="absolute left-1 top-1 flex items-center gap-0.5 rounded bg-amber-400/95 px-1.5 py-0.5 text-[9px] font-semibold text-amber-950 shadow"
                >
                  <TriangleAlert size={10} />
                  {audioIssue === "no-audio" ? "ไม่มีเสียง" : "เสียงเบามาก"}
                </span>
              )}
              <button
                type="button"
                aria-label={`เพิ่ม ${a.name} ลงไทม์ไลน์`}
                onClick={() => addAssetToTimeline(a)}
                className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-ed-accent text-black opacity-100 shadow transition lg:h-6 lg:w-6 lg:opacity-0 lg:group-hover:opacity-100"
              >
                <Plus size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TextTab() {
  const groups: { title: string; roles: string[] }[] = [
    { title: "เฮดไลน์ / ฮุก", roles: ["title"] },
    { title: "ป้ายราคา · CTA · ป้ายเล็ก", roles: ["price", "cta", "label"] },
  ];
  return (
    <div>
      <PanelTitle hint="กดเพื่อเพิ่มที่หัวอ่าน แล้วแก้ข้อความในแผงขวา">ข้อความ</PanelTitle>
      {groups.map((g) => (
        <div key={g.title} className="px-4 pb-3">
          <h3 className="mb-2 text-[11px] text-ed-muted">{g.title}</h3>
          <div className="grid gap-2">
            {Object.entries(TEXT_PRESETS)
              .filter(([, p]) => g.roles.includes(p.role))
              .map(([id, p]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => addText(id)}
                  className="grid h-14 place-items-center overflow-hidden rounded-lg bg-[#2a2a30] px-2 hover:ring-1 hover:ring-ed-accent"
                >
                  <span
                    style={{
                      fontFamily: FONT_FAMILIES[p.style.font],
                      fontWeight: p.style.weight,
                      color: p.style.color,
                      background: p.style.background ?? undefined,
                      padding: p.style.background ? "2px 10px" : undefined,
                      borderRadius: p.style.background ? 10 : undefined,
                      WebkitTextStroke: p.style.strokeWidth ? `${Math.min(3, p.style.strokeWidth / 4)}px ${p.style.strokeColor}` : undefined,
                      paintOrder: "stroke fill",
                      textShadow: p.style.shadow ? "0 2px 6px rgba(0,0,0,.6)" : undefined,
                      fontSize: 18,
                    }}
                  >
                    {p.label}
                  </span>
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CaptionsTab({ onOpenAI }: { onOpenAI?: () => void }) {
  const setRightTab = useEditor((s) => s.setRightTab);
  const captions = useEditor((s) => s.project.clips.filter((c) => c.type === "text" && c.role === "caption").length);
  const applyStyle = (presetId: string) => {
    const preset = TEXT_PRESETS[presetId];
    useEditor.getState().commit((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.type === "text" && c.role === "caption" ? { ...c, style: { ...preset.style } } : c)),
    }));
  };
  return (
    <div>
      <PanelTitle hint="ซับไทยตัดบรรทัดตามคำ (ไม่ตัดกลางคำ) · เน้นคำสำคัญเป็นสีได้">ซับไตเติล</PanelTitle>
      <div className="space-y-2 px-4">
        <button
          type="button"
          onClick={() => (onOpenAI ? onOpenAI() : setRightTab("ai"))}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-ed-accent px-3 py-2.5 text-xs font-semibold text-black"
        >
          <Wand2 size={14} /> ให้ AI ถอดเสียงทำซับ
        </button>
        <p className="text-[11px] text-ed-muted">พิมพ์ในแชท AI เช่น “ทำซับให้หน่อย ขาวขอบดำ เน้นคำว่า ติดทน”</p>
        <button
          type="button"
          onClick={() => addText("caption-classic")}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-ed-panel-2 px-3 py-2 text-xs ring-1 ring-ed-line hover:ring-white/30"
        >
          <Plus size={14} /> เพิ่มซับเอง 1 บรรทัด
        </button>
      </div>
      <div className="px-4 pb-4 pt-4">
        <h3 className="mb-2 text-[11px] text-ed-muted">สไตล์ซับ {captions > 0 && `(ใช้กับซับทั้งหมด ${captions} บรรทัด)`}</h3>
        <div className="grid gap-2">
          {Object.entries(TEXT_PRESETS)
            .filter(([, p]) => p.role === "caption")
            .map(([id, p]) => (
              <button
                key={id}
                type="button"
                onClick={() => (captions ? applyStyle(id) : addText(id))}
                className="grid h-12 place-items-center rounded-lg bg-[#3a3f4a] hover:ring-1 hover:ring-ed-accent"
              >
                <span
                  style={{
                    fontFamily: FONT_FAMILIES[p.style.font],
                    fontWeight: p.style.weight,
                    color: p.style.color,
                    background: p.style.background ?? undefined,
                    padding: p.style.background ? "2px 8px" : undefined,
                    borderRadius: 6,
                    WebkitTextStroke: p.style.strokeWidth ? `${Math.min(3, p.style.strokeWidth / 4)}px ${p.style.strokeColor}` : undefined,
                    paintOrder: "stroke fill",
                    textShadow: p.style.shadow ? "0 2px 6px rgba(0,0,0,.6)" : undefined,
                    fontSize: 16,
                  }}
                >
                  {p.label} <span style={{ color: p.style.highlightColor }}>เน้นคำ</span>
                </span>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

function LibraryTab({ items, title }: { items: LibraryItem[]; title: string }) {
  return (
    <div>
      <PanelTitle hint="ปลอดลิขสิทธิ์ ใช้เชิงพาณิชย์ได้ · ลากลงไทม์ไลน์หรือกด +">{title}</PanelTitle>
      <ul className="space-y-1.5 px-3 pb-4">
        {items.map((it) => (
          <li
            key={it.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("application/x-edity-library", it.id)}
            className="flex items-center gap-2 rounded-lg bg-ed-panel-2 px-2 py-2 ring-1 ring-ed-line"
          >
            <button
              type="button"
              aria-label={`ฟังตัวอย่าง ${it.label}`}
              onClick={() => previewSound(it.url)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <Play size={14} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <span className="truncate">{it.label}</span>
                <span className="shrink-0 text-[10px] text-ed-muted">{it.bpm ? `${it.bpm} BPM` : `${it.duration.toFixed(1)}s`}</span>
              </div>
              <p className="truncate text-[10px] text-ed-muted">{it.use}</p>
            </div>
            <button
              type="button"
              aria-label={`เพิ่ม ${it.label}`}
              onClick={() => addLibraryItem(it)}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ed-accent text-black"
            >
              <Plus size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StickersTab() {
  return (
    <div>
      <PanelTitle hint="กดเพื่อวางที่หัวอ่าน แล้วลากย้ายในจอพรีวิว">สติกเกอร์</PanelTitle>
      <div className="grid grid-cols-5 gap-1.5 px-4 pb-4">
        {STICKER_SET.map((e) => (
          <button key={e} type="button" onClick={() => addSticker(e)} className="grid aspect-square place-items-center rounded-lg bg-ed-panel-2 text-2xl hover:bg-white/10">
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

function EffectsTab() {
  return (
    <div>
      <PanelTitle hint="วางเป็นเลเยอร์เอฟเฟกต์ที่หัวอ่าน ครอบทุกอย่างที่อยู่ข้างใต้">เอฟเฟกต์</PanelTitle>
      <div className="grid grid-cols-2 gap-2 px-4 pb-4">
        {(Object.keys(EFFECT_LABELS) as EffectKind[]).map((k) => (
          <button key={k} type="button" onClick={() => addEffect(k)} className="rounded-lg bg-ed-panel-2 px-3 py-3 text-xs ring-1 ring-ed-line hover:ring-ed-accent">
            {EFFECT_LABELS[k]}
          </button>
        ))}
      </div>
    </div>
  );
}

function TransitionsTab() {
  const [msg, setMsg] = useState("");
  return (
    <div>
      <PanelTitle hint="ใส่ที่ต้นคลิปที่เลือก (หรือคลิปใต้หัวอ่าน)">ทรานสิชัน</PanelTitle>
      <div className="grid grid-cols-2 gap-2 px-4">
        {(Object.keys(TRANSITION_LABELS) as TransitionType[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setMsg(applyTransition(k) ? `ใส่ “${TRANSITION_LABELS[k]}” แล้ว` : "เลือกคลิปวิดีโอก่อน")}
            className="rounded-lg bg-ed-panel-2 px-3 py-3 text-xs ring-1 ring-ed-line hover:ring-ed-accent"
          >
            {TRANSITION_LABELS[k]}
          </button>
        ))}
      </div>
      {msg && <p className="px-4 pt-3 text-[11px] text-ed-muted">{msg}</p>}
    </div>
  );
}

function FiltersTab() {
  const hasSel = useEditor((s) => s.selection.length > 0);
  return (
    <div>
      <PanelTitle hint={hasSel ? "ใช้กับคลิปที่เลือก" : "ยังไม่ได้เลือกคลิป — ใช้กับวิดีโอทั้งหมด"}>ฟิลเตอร์</PanelTitle>
      <div className="grid grid-cols-2 gap-2 px-4 pb-4">
        {Object.entries(FILTER_PRESETS).map(([id, f]) => (
          <button
            key={id}
            type="button"
            onClick={() => applyFilter(id, !hasSel)}
            className="rounded-lg bg-ed-panel-2 px-3 py-2.5 text-left ring-1 ring-ed-line hover:ring-ed-accent"
          >
            <div className="text-xs font-medium">{f.label}</div>
            <div className="mt-0.5 text-[10px] leading-snug text-ed-muted">{f.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function CanvasTab() {
  const aspect = useEditor((s) => s.project.aspectRatio);
  const bg = useEditor((s) => s.project.background);
  const commit = useEditor((s) => s.commit);
  return (
    <div>
      <PanelTitle hint="เปลี่ยนสัดส่วนได้ตลอด ตำแหน่งข้อความคิดเป็น % ของจอจึงไม่เพี้ยน">ขนาดและพื้นหลัง</PanelTitle>
      <div className="grid gap-2 px-4">
        {(Object.keys(ASPECT_SIZES) as AspectRatio[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => commit((p) => ({ ...p, aspectRatio: r }))}
            className={cx(
              "flex items-center justify-between rounded-lg px-3 py-2.5 text-xs ring-1",
              aspect === r ? "bg-ed-accent/15 text-ed-accent ring-ed-accent/50" : "bg-ed-panel-2 ring-ed-line hover:ring-white/30",
            )}
          >
            <span>{ASPECT_SIZES[r].label}</span>
            <span className="text-ed-muted">
              {ASPECT_SIZES[r].w}×{ASPECT_SIZES[r].h}
            </span>
          </button>
        ))}
      </div>
      <div className="px-4 py-4">
        <h3 className="mb-2 text-[11px] text-ed-muted">พื้นหลัง (เมื่อวิดีโอไม่เต็มจอ)</h3>
        <div className="flex flex-wrap gap-2">
          {[
            { v: "blur", l: "เบลอ" },
            { v: "#000000", l: "ดำ" },
            { v: "#ffffff", l: "ขาว" },
            { v: "#ffd6e7", l: "ชมพู" },
            { v: "#c9f26b", l: "ไลม์" },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              onClick={() => commit((p) => ({ ...p, background: o.v }))}
              className={cx("rounded-lg px-3 py-1.5 text-xs ring-1", bg === o.v ? "ring-ed-accent text-ed-accent" : "ring-ed-line")}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
