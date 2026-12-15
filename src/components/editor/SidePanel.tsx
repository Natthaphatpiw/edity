"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Clapperboard,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Search,
  Smile,
  Sparkles,
  TriangleAlert,
  Type,
  Upload,
  Loader2,
  MessageSquareText,
} from "lucide-react";
import type { MediaAsset } from "@/lib/editor/types";
import { blobForAsset } from "@/lib/editor/persist";
import { mainTrack } from "@/lib/editor/ops";
import { handOver, handOverOverlays } from "@/lib/studio/intake";
import { AssetPromptModal, type PromptModalItem } from "@/components/studio/AssetPromptModal";
import { useEditor } from "@/lib/editor/store";
import type { EffectKind, TransitionType } from "@/lib/editor/types";
import { useAssistant } from "@/lib/editor/assistant-store";
import { EFFECT_LABELS, FILTER_PRESETS, STICKER_SET, TEXT_PRESETS, TRANSITION_LABELS, textPreset } from "@/lib/editor/presets";
import { MUSIC_LIBRARY, SFX_LIBRARY, type LibraryItem } from "@/lib/library/catalog";
import { previewSound, stopPreview } from "@/lib/editor/playback";
import { soundToItem, useSounds } from "@/lib/library/online";
import { SOUND_CATEGORIES, type SoundKind } from "@/lib/api/types";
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
import { Chip, btn, cx, fmtTime } from "./ui";
import { AIImageTab } from "./AIImageTab";

type Tab = "media" | "audio" | "text" | "stickers" | "effects" | "transitions" | "filters" | "ai-image";

/** the category row: the order editors are used to (media, sound, text, decoration, colour), Edity's own AI pictures last */
const TABS: { id: Tab; label: string; icon: typeof Film }[] = [
  { id: "media", label: "สื่อ", icon: Film },
  { id: "audio", label: "เสียง", icon: Music2 },
  { id: "text", label: "ข้อความ", icon: Type },
  { id: "stickers", label: "สติกเกอร์", icon: Smile },
  { id: "effects", label: "เอฟเฟกต์", icon: Sparkles },
  { id: "transitions", label: "ทรานสิชัน", icon: Clapperboard },
  { id: "filters", label: "ฟิลเตอร์", icon: Palette },
  { id: "ai-image", label: "ภาพ AI", icon: ImagePlus },
];

export function SidePanel() {
  const [tab, setTab] = useState<Tab>("media");
  const [audioKind, setAudioKind] = useState<SoundKind>("music");
  const [textKind, setTextKind] = useState<"text" | "captions">("text");
  return (
    <div className="flex h-full min-h-0 flex-col">
      <nav className="ed-scroll flex shrink-0 items-stretch overflow-x-auto border-b border-ed-line bg-ed-panel px-1 dock:grid dock:grid-cols-4 dock:overflow-visible dock:xl:grid-cols-8" role="tablist" aria-label="หมวดของคลัง">
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.id)}
              className={cx(
                "relative flex min-w-[58px] flex-1 shrink-0 flex-col items-center gap-0.5 rounded-lg px-0.5 pb-2.5 pt-2 text-xs transition-colors dock:min-w-0",
                on ? "font-semibold text-ed-text" : "text-ed-muted hover:bg-n-100 hover:text-ed-text",
              )}
            >
              <t.icon size={18} strokeWidth={on ? 2.3 : 2} aria-hidden />
              <span className="whitespace-nowrap">{t.label}</span>
              {on && <span aria-hidden className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-lime ring-1 ring-lime-deep" />}
            </button>
          );
        })}
      </nav>
      <div className="ed-scroll min-h-0 min-w-0 flex-1 overflow-y-auto bg-ed-panel">
        {tab === "media" && <MediaTab />}
        {tab === "ai-image" && <AIImageTab />}
        {tab === "audio" && (
          <>
            <SubTabs
              label="ชนิดของเสียง"
              value={audioKind}
              onChange={setAudioKind}
              options={[
                { value: "music", label: "เพลงประกอบ" },
                { value: "sfx", label: "เสียงเอฟเฟกต์" },
              ]}
            />
            {audioKind === "music" ? (
              <LibraryTab key="music" kind="music" builtIn={MUSIC_LIBRARY} title="เพลงประกอบ" />
            ) : (
              <LibraryTab key="sfx" kind="sfx" builtIn={SFX_LIBRARY} title="เสียงเอฟเฟกต์" />
            )}
          </>
        )}
        {tab === "text" && (
          <>
            <SubTabs
              label="ชนิดของข้อความ"
              value={textKind}
              onChange={setTextKind}
              options={[
                { value: "text", label: "ข้อความ" },
                { value: "captions", label: "ซับไตเติล" },
              ]}
            />
            {textKind === "text" ? <TextTab /> : <CaptionsTab />}
          </>
        )}
        {tab === "stickers" && <StickersTab />}
        {tab === "effects" && <EffectsTab />}
        {tab === "transitions" && <TransitionsTab />}
        {tab === "filters" && <FiltersTab />}
      </div>
    </div>
  );
}

function SubTabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex gap-1.5 px-4 pt-3" role="group" aria-label={label}>
      {options.map((o) => (
        <Chip key={o.value} active={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

function PanelTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="px-4 pb-2 pt-3.5">
      <h2 className="text-sm font-semibold text-ed-text">{children}</h2>
      {hint && <p className="mt-0.5 text-xs leading-relaxed text-ed-muted">{hint}</p>}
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
  const [asking, setAsking] = useState<{ asset: MediaAsset; item: PromptModalItem; items: PromptModalItem[] } | null>(null);
  const [told, setTold] = useState<string | null>(null);
  const project = useEditor((s) => s.project);
  const onMain = useMemo(() => {
    const main = mainTrack(project);
    return new Set(project.clips.filter((c) => c.trackId === main.id && c.type === "video").map((c) => (c as { assetId: string }).assetId));
  }, [project]);

  /** opens the "where should this go" note for a picture or a second clip already in the library */
  const askPlacement = async (a: MediaAsset) => {
    const blob = await blobForAsset(a.id, a.url).catch(() => null);
    if (!blob) return;
    const file = blob instanceof File ? blob : new File([blob], a.name, { type: blob.type });
    const item: PromptModalItem = { id: a.id, file, kind: a.kind === "video" ? "overlay" : "picture", initialPrompt: a.userPrompt };
    setAsking({ asset: a, item, items: [item] });
  };
  const savePlacement = (prompts: Record<string, string>) => {
    if (!asking) return;
    const { asset, item } = asking;
    const note = prompts[asset.id]?.trim();
    // a note marks the file as given to Edity to place: the next request reads and places it
    if (note) (item.kind === "overlay" ? handOverOverlays : handOver)([item.file]);
    useEditor.getState().commit((p) => ({ ...p, assets: p.assets.map((x) => (x.id === asset.id ? { ...x, userPrompt: note || undefined } : x)) }));
    setTold(note ? asset.id : null);
    setAsking(null);
  };

  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setErr(await importFiles(files));
    setBusy(false);
  };

  return (
    <div>
      <PanelTitle hint="วิดีโอ เสียง หรือรูป แนะนำแนวตั้ง 9:16 ไฟล์อยู่ในเครื่องคุณ">คลังสื่อ</PanelTitle>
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
            over ? "border-ed-accent bg-sky-tint text-sky-ink" : "border-n-300 text-n-700 hover:border-n-400 hover:bg-ed-panel-2",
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
          <p key={m} role="alert" className="mt-2 text-xs text-bad">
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
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-edity-asset", a.id);
                // the timeline can read only the types while dragging; this one opens its "new row" strip
                if (a.kind !== "audio") e.dataTransfer.setData("application/x-edity-visual", "1");
              }}
              className="group relative cursor-grab overflow-hidden rounded-lg bg-ed-panel-2 ring-1 ring-ed-line"
            >
              <div className="relative grid aspect-square place-items-center overflow-hidden bg-n-100">
                {a.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : a.kind === "audio" ? (
                  <AudioLines size={22} className="text-ed-muted" />
                ) : (
                  <ImageIcon size={22} className="text-ed-muted" />
                )}
              </div>
              <div className="flex items-center justify-between gap-1 px-1.5 py-1 text-xs text-ed-muted">
                <span className="truncate">{a.name}</span>
                {a.duration > 0 && <span className="shrink-0 tabular-nums">{fmtTime(a.duration)}</span>}
              </div>
              {sig === "pending" && (
                <span className="absolute left-1 top-1 rounded bg-n-900/75 px-1 text-xs text-white">วิเคราะห์เสียง…</span>
              )}
              {audioIssue && (
                <span
                  title={
                    audioIssue === "no-audio"
                      ? "ไฟล์ต้นฉบับนี้ไม่มีเสียงหรือเสียงเงียบสนิท กรุณาตรวจสอบไฟล์"
                      : `เสียงต้นฉบับเบาผิดปกติ (พีค ${peakDb ?? "?"} dBFS) แนะนำให้ตรวจสอบไฟล์ต้นฉบับ`
                  }
                  className="absolute left-1 top-1 flex items-center gap-0.5 rounded bg-warn-tint px-1.5 py-0.5 text-xs font-semibold text-warn ring-1 ring-warn/30"
                >
                  <TriangleAlert size={10} />
                  {audioIssue === "no-audio" ? "ไม่มีเสียง" : "เสียงเบามาก"}
                </span>
              )}
              {(a.kind === "image" || (a.kind === "video" && !onMain.has(a.id))) && (
                <button
                  type="button"
                  aria-label={a.userPrompt ? `แก้คำสั่งวาง ${a.name}` : `บอก AI ว่าจะวาง ${a.name} ตรงไหน`}
                  title={a.userPrompt ? `สั่งไว้: ${a.userPrompt}` : "บอก AI ว่าจะวางตรงไหน"}
                  onClick={() => void askPlacement(a)}
                  className={cx(
                    "absolute bottom-8 right-1 grid h-7 w-10 place-items-center rounded-full shadow-object transition pointer-coarse:h-11",
                    a.userPrompt ? "bg-ed-accent text-white" : "bg-white text-ed-text ring-1 ring-ed-line hover:bg-ed-panel-2",
                    !a.userPrompt && "mouse:w-7 mouse:opacity-0 mouse:focus-visible:opacity-100 mouse:group-hover:opacity-100",
                  )}
                >
                  <MessageSquareText size={14} />
                </button>
              )}
              <button
                type="button"
                aria-label={`เพิ่ม ${a.name} ลงไทม์ไลน์`}
                onClick={() => addAssetToTimeline(a)}
                className="absolute right-1 top-1 grid h-7 w-10 place-items-center rounded-full bg-ed-text text-white opacity-100 shadow-object transition hover:bg-n-700 pointer-coarse:h-11 mouse:w-7 mouse:opacity-0 mouse:focus-visible:opacity-100 mouse:group-hover:opacity-100"
              >
                <Plus size={14} />
              </button>
            </div>
          );
        })}
      </div>
      {told && (
        <p role="status" className="px-4 pb-4 text-xs leading-relaxed text-ed-muted">
          บันทึกคำสั่งแล้ว พิมพ์บอกน้อง Edity ว่า “วางรูปที่สั่งไว้ให้หน่อย” แล้ว AI จะวางให้ตามที่บอก
        </p>
      )}
      {asking && <AssetPromptModal items={asking.items} editing={!!asking.asset.userPrompt} onSave={savePlacement} onSkip={() => setAsking(null)} />}
    </div>
  );
}

function TextTab() {
  const groups: { title: string; roles: string[] }[] = [
    { title: "เฮดไลน์ / ฮุก", roles: ["title"] },
    { title: "ป้ายราคา ชวนกด ป้ายเล็ก", roles: ["price", "cta", "label"] },
  ];
  return (
    <div>
      <PanelTitle hint="กดเพื่อเพิ่มที่หัวอ่าน แล้วแก้ข้อความในแผงขวา">ข้อความ</PanelTitle>
      {groups.map((g) => (
        <div key={g.title} className="px-4 pb-3">
          <h3 className="mb-2 text-xs font-medium text-n-700">{g.title}</h3>
          <div className="grid grid-cols-1 gap-2">
            {Object.entries(TEXT_PRESETS)
              .filter(([, p]) => g.roles.includes(p.role))
              .map(([id, p]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => addText(id)}
                  className="grid h-14 place-items-center overflow-hidden rounded-lg bg-n-800 px-2 ring-1 ring-n-900/10 transition hover:ring-2 hover:ring-ed-accent"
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

function CaptionsTab() {
  const captions = useEditor((s) => s.project.clips.filter((c) => c.type === "text" && c.role === "caption").length);
  const applyStyle = (presetId: string) => {
    const preset = textPreset(presetId, "caption-kol-clean");
    useEditor.getState().commit((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.type === "text" && c.role === "caption" ? { ...c, style: { ...preset.style } } : c)),
    }));
  };
  return (
    <div>
      <PanelTitle hint="ซับไทยตัดบรรทัดตามคำ ไม่ตัดกลางคำ เน้นคำสำคัญเป็นสีได้">ซับไตเติล</PanelTitle>
      <div className="space-y-2 px-4">
        <button
          type="button"
          onClick={() => useAssistant.getState().setOpen(true)}
          className={cx(btn.sky, "h-10 w-full")}
        >
          ให้น้อง Edity ถอดเสียงทำซับ
        </button>
        <p className="text-xs leading-relaxed text-ed-muted">พิมพ์บอกน้อง Edity ได้เลย เช่น “ทำซับให้หน่อย ขาวขอบดำ เน้นคำว่า ติดทน”</p>
        <button
          type="button"
          onClick={() => addText("caption-kol-clean")}
          className={cx(btn.line, "h-10 w-full")}
        >
          <Plus size={14} /> เพิ่มซับเอง 1 บรรทัด
        </button>
      </div>
      <div className="px-4 pb-4 pt-4">
        <h3 className="mb-2 text-xs font-medium text-n-700">สไตล์ซับ {captions > 0 && `(ใช้กับซับทั้งหมด ${captions} บรรทัด)`}</h3>
        <div className="grid grid-cols-1 gap-2">
          {Object.entries(TEXT_PRESETS)
            .filter(([, p]) => p.role === "caption")
            .map(([id, p]) => (
              <button
                key={id}
                type="button"
                onClick={() => (captions ? applyStyle(id) : addText(id))}
                className="grid h-12 place-items-center rounded-lg bg-n-700 ring-1 ring-n-900/10 transition hover:ring-2 hover:ring-ed-accent"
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

/** where each built-in sound sits among the library's categories */
const BUILT_IN_CATEGORY: Record<string, string> = {
  "upbeat-pop": "upbeat",
  "hype-trap": "hype",
  "chill-lofi": "chill",
  "luxury-ambient": "luxury",
  text_pop: "pop",
  highlight: "ding",
  product_reveal: "ambient-hit",
  beauty: "ding",
  transition: "whoosh",
  impact: "impact",
  comedy: "comedy",
  ui: "click",
};

interface SoundRow {
  item: LibraryItem;
  category: string;
  /** the line under the name */
  note: string;
  /** lower-cased text the search box matches */
  haystack: string;
}

const soundLength = (it: LibraryItem) => (it.kind === "music" ? fmtTime(it.duration) : `${it.duration.toFixed(1)} วิ`);

function LibraryTab({ kind, builtIn, title }: { kind: SoundKind; builtIn: LibraryItem[]; title: string }) {
  const { sounds, failed, retry } = useSounds(kind);
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => stopPreview, []);

  const labels = SOUND_CATEGORIES[kind];
  const rows = useMemo<SoundRow[]>(() => {
    const own = builtIn.map((item): SoundRow => {
      const cat = BUILT_IN_CATEGORY[item.meta?.category ?? item.id] ?? "";
      return { item, category: cat, note: item.use.replace(" · ", ", "), haystack: `${item.label} ${item.use} ${item.tags.join(" ")}`.toLowerCase() };
    });
    const online = (sounds ?? []).map((s): SoundRow => {
      const credit = [s.author, s.sourceName].filter(Boolean).join(", ");
      return {
        item: soundToItem(s),
        category: s.category,
        note: [labels[s.category], credit, s.licence].filter(Boolean).join(", "),
        haystack: `${s.label} ${s.title} ${s.tags.join(" ")} ${labels[s.category] ?? ""} ${s.author}`.toLowerCase(),
      };
    });
    // the online ones follow the order of the category chips
    const order = Object.keys(labels);
    online.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
    return [...own, ...online];
  }, [builtIn, sounds, labels]);

  const used = useMemo(() => Object.keys(labels).filter((k) => rows.some((r) => r.category === k)), [labels, rows]);
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => (!category || r.category === category) && (!needle || r.haystack.includes(needle)));

  const toggle = (it: LibraryItem) => setPlaying(previewSound(it.url, () => setPlaying((p) => (p === it.id ? null : p))) ? it.id : null);

  return (
    <div>
      <PanelTitle hint="ใช้ในคลิปขายของได้ ไม่ต้องให้เครดิต ลากลงไทม์ไลน์หรือกด +">{title}</PanelTitle>
      <div className="px-3">
        <label className="flex h-9 items-center gap-2 rounded-lg bg-ed-panel px-2.5 ring-1 ring-ed-line focus-within:ring-ed-accent pointer-coarse:h-11">
          <Search size={14} className="shrink-0 text-ed-muted" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={kind === "music" ? "ค้นหาเพลง เช่น ชิล, piano" : "ค้นหาเสียง เช่น ป๊อป, coin"}
            aria-label={kind === "music" ? "ค้นหาเพลง" : "ค้นหาเสียงเอฟเฟกต์"}
            className="min-w-0 flex-1 bg-transparent text-xs text-ed-text outline-none placeholder:text-n-500"
          />
        </label>
        {used.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="หมวด">
            <Chip active={!category} onClick={() => setCategory("")}>
              ทั้งหมด
            </Chip>
            {used.map((k) => (
              <Chip key={k} active={category === k} onClick={() => setCategory(category === k ? "" : k)}>
                {labels[k]}
              </Chip>
            ))}
          </div>
        )}
      </div>
      <ul className="mt-3 space-y-1.5 px-3 pb-3">
        {shown.map(({ item: it, note }) => (
          <li
            key={it.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("application/x-edity-library", it.id)}
            className="flex cursor-grab items-center gap-2 rounded-lg bg-ed-panel px-2 py-2 ring-1 ring-ed-line transition-colors hover:bg-ed-panel-2"
          >
            <button
              type="button"
              aria-label={playing === it.id ? `หยุด ${it.label}` : `ฟังตัวอย่าง ${it.label}`}
              aria-pressed={playing === it.id}
              onClick={() => toggle(it)}
              className={cx(
                "grid h-8 w-10 shrink-0 place-items-center rounded-full transition-colors pointer-coarse:h-11 mouse:w-8",
                playing === it.id ? "bg-sky-tint text-sky-ink" : "bg-n-100 text-n-700 hover:bg-n-200",
              )}
            >
              {playing === it.id ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ed-text">
                <span className="truncate">{it.label}</span>
                <span className="tnum shrink-0 text-xs font-normal text-ed-muted">{it.bpm ? `${it.bpm} BPM` : soundLength(it)}</span>
              </div>
              <p className="truncate text-xs text-ed-muted">{note}</p>
            </div>
            <button
              type="button"
              aria-label={`เพิ่ม ${it.label}`}
              onClick={() => addLibraryItem(it)}
              className="grid h-7 w-10 shrink-0 place-items-center rounded-full bg-ed-text text-white transition-colors hover:bg-n-700 pointer-coarse:h-11 mouse:w-7"
            >
              <Plus size={14} />
            </button>
          </li>
        ))}
      </ul>
      <div className="px-4 pb-5 text-xs leading-relaxed text-ed-muted">
        {shown.length === 0 && (sounds || failed) && <p>ไม่พบเสียงที่ตรงกับที่ค้นหา ลองคำอื่นหรือเลือกหมวดอื่น</p>}
        {!sounds && !failed && (
          <p className="flex items-center gap-2">
            <Loader2 size={12} className="animate-spin" aria-hidden /> กำลังโหลดคลังเสียงเพิ่มเติม
          </p>
        )}
        {failed && (
          <p>
            โหลดคลังเสียงเพิ่มเติมไม่ได้ ตอนนี้แสดงเฉพาะเสียงที่มากับแอป{" "}
            <button type="button" onClick={retry} className="font-medium text-ed-accent underline underline-offset-2">
              ลองอีกครั้ง
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

function StickersTab() {
  return (
    <div>
      <PanelTitle hint="กดเพื่อวางที่หัวอ่าน แล้วลากย้ายในจอพรีวิว">สติกเกอร์</PanelTitle>
      <div className="grid grid-cols-5 gap-1.5 px-4 pb-4">
        {STICKER_SET.map((e) => (
          <button key={e} type="button" onClick={() => addSticker(e)} className="grid aspect-square place-items-center rounded-lg bg-ed-panel-2 text-2xl ring-1 ring-ed-line transition-colors hover:bg-n-100">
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
          <button key={k} type="button" onClick={() => addEffect(k)} className="min-h-11 rounded-lg bg-ed-panel px-3 py-3 text-xs text-ed-text ring-1 ring-ed-line transition hover:ring-n-400">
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
            className="min-h-11 rounded-lg bg-ed-panel px-3 py-3 text-xs text-ed-text ring-1 ring-ed-line transition hover:ring-n-400"
          >
            {TRANSITION_LABELS[k]}
          </button>
        ))}
      </div>
      {msg && <p role="status" className="px-4 pt-3 text-xs text-ed-muted">{msg}</p>}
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
            className="rounded-lg bg-ed-panel px-3 py-2.5 text-left ring-1 ring-ed-line transition hover:ring-n-400"
          >
            <div className="text-xs font-medium text-ed-text">{f.label}</div>
            <div className="mt-0.5 text-xs leading-snug text-ed-muted">{f.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
