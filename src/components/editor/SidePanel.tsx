"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Image as ImageIcon, Loader2, MessageSquareText, Pause, Play, Plus, Search, TriangleAlert } from "lucide-react";
import { Duo } from "@/components/ui/Duo";
import { LoadMore } from "@/components/ui/LoadMore";
import { Segmented } from "@/components/ui/Pick";
import { ASPECT_SIZES, type AspectRatio, type ImageClip, type MediaAsset, type VideoClip } from "@/lib/editor/types";
import { useLookSamples } from "@/lib/editor/look-samples";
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
  addAssetAsLayer,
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
import { BackgroundControls } from "./Inspector";
import type { LibraryPage } from "./tools";

/** one page of the library: what it shows is picked on the rail (or the bottom dock of a phone) */
export function SidePanel({ page }: { page: LibraryPage }) {
  const [audioKind, setAudioKind] = useState<SoundKind>("music");
  return (
    <div className="ed-scroll h-full min-w-0 overflow-y-auto">
      {page === "media" && <MediaTab key="media" />}
      {page === "overlay" && <MediaTab key="overlay" layer />}
      {page === "ai-image" && <AIImageTab />}
      {page === "audio" && (
        <>
          <PanelTitle hint="ใช้ในคลิปขายของได้ ไม่ต้องให้เครดิต ลากลงไทม์ไลน์หรือกดบวก">เสียง</PanelTitle>
          <div className="px-4 pb-3">
            <Segmented
              label="ชนิดของเสียง"
              size="sm"
              value={audioKind}
              onChange={setAudioKind}
              options={[
                ["music", "เพลงประกอบ"],
                ["sfx", "เสียงเอฟเฟกต์"],
              ]}
              className="flex !bg-n-100"
            />
          </div>
          {audioKind === "music" ? <LibraryTab key="music" kind="music" builtIn={MUSIC_LIBRARY} /> : <LibraryTab key="sfx" kind="sfx" builtIn={SFX_LIBRARY} />}
        </>
      )}
      {page === "text" && <TextTab />}
      {page === "captions" && <CaptionsTab />}
      {page === "stickers" && <StickersTab />}
      {page === "effects" && <EffectsTab />}
      {page === "transitions" && <TransitionsTab />}
      {page === "filters" && <FiltersTab />}
      {page === "size" && <SizeTab />}
      {page === "background" && (
        <div>
          <PanelTitle>พื้นหลัง</PanelTitle>
          <div className="space-y-3 px-4 pb-4">
            <BackgroundControls />
          </div>
        </div>
      )}
    </div>
  );
}

function PanelTitle({ children, hint, action }: { children: React.ReactNode; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="px-4 pb-3 pt-4 undock:pt-1">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ed-text undock:sr-only">{children}</h2>
        {action}
      </div>
      {hint && <p className="mt-0.5 text-xs leading-relaxed text-ed-muted">{hint}</p>}
    </div>
  );
}

/** the frame shapes, drawn to scale so the choice can be seen before it is read */
function SizeTab() {
  const aspect = useEditor((s) => s.project.aspectRatio);
  return (
    <div>
      <PanelTitle hint="คลิปบนไทม์ไลน์ปรับตามสัดส่วนที่เลือกทันที">ขนาด</PanelTitle>
      <div className="grid grid-cols-2 gap-2 px-4 pb-4" role="radiogroup" aria-label="สัดส่วนภาพ">
        {(Object.entries(ASPECT_SIZES) as [AspectRatio, (typeof ASPECT_SIZES)[AspectRatio]][]).map(([k, v]) => {
          const on = k === aspect;
          const f = 40 / Math.max(v.w, v.h);
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => useEditor.getState().commit((p) => ({ ...p, aspectRatio: k }))}
              className={cx("flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-xs transition-colors", on ? "bg-ed-text font-medium text-white" : "bg-n-100 text-ed-text hover:bg-n-200")}
            >
              <span className="grid size-10 place-items-center">
                <span className={cx("block rounded-[3px] border-2", on ? "border-white" : "border-ed-text")} style={{ width: v.w * f, height: v.h * f }} />
              </span>
              <span className="text-center leading-tight">{v.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** the files of this project. As the "ซ้อนคลิป" page, adding one puts it on a layer over the main clip */
function MediaTab({ layer }: { layer?: boolean }) {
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
    <div
      className={cx("min-h-full transition-colors", over && "bg-note-sky")}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(false);
        void handle(e.dataTransfer.files);
      }}
    >
      <PanelTitle
        hint={layer ? "เลือกรูปหรือวิดีโอมาวางทับคลิปหลักตรงหัวอ่าน" : "วิดีโอ เสียง หรือรูป แนะนำแนวตั้ง 9:16 ไฟล์อยู่ในเครื่องคุณ"}
        action={
          assets.length > 0 && (
            <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={cx(btn.ink, "h-9 shrink-0 font-medium undock:ml-auto pointer-coarse:h-11")}>
              {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
              {busy ? "กำลังนำเข้า" : "เพิ่มคลิป"}
            </button>
          )
        }
      >
        {layer ? "ซ้อนคลิป" : "คลิปของฉัน"}
      </PanelTitle>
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
      {assets.length === 0 && (
        <div className="px-4">
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="dropzone flex w-full flex-col items-center gap-2 px-4 py-9 text-sm text-ed-text">
            {busy ? <Loader2 size={26} className="animate-spin" /> : <Duo name="upload" size={30} />}
            <span className="font-medium">{busy ? "กำลังนำเข้า…" : "เพิ่มคลิป"}</span>
            {!busy && <span className="text-xs text-ed-muted undock:hidden">หรือลากไฟล์มาวางตรงนี้</span>}
          </button>
        </div>
      )}
      {err.map((m) => (
        <p key={m} role="alert" className="mx-4 mt-2 rounded-xl bg-bad-tint px-3 py-2 text-xs text-bad">
          {m}
        </p>
      ))}
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3 px-4 pb-4 undock:grid-cols-3 sm:undock:grid-cols-5">
        {assets.filter((a) => !layer || a.kind !== "audio").map((a) => {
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
              className="group relative min-w-0 cursor-grab"
            >
              <div className="relative grid aspect-[6/5] place-items-center overflow-hidden rounded-2xl bg-n-100">
                {a.thumbnail || a.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.thumbnail ?? a.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : a.kind === "audio" ? (
                  <AudioLines size={22} className="text-ed-muted" />
                ) : (
                  <ImageIcon size={22} className="text-ed-muted" />
                )}
              </div>
              <div className="px-0.5 pt-1 text-xs">
                <p className="truncate text-ed-text">{a.name}</p>
                {a.duration > 0 && <p className="tnum text-ed-muted">{fmtTime(a.duration)}</p>}
              </div>
              {sig === "pending" && (
                <span className="absolute left-1.5 top-1.5 rounded-md bg-n-900/75 px-1.5 text-xs text-white">วิเคราะห์เสียง…</span>
              )}
              {audioIssue && (
                <span
                  title={
                    audioIssue === "no-audio"
                      ? "ไฟล์ต้นฉบับนี้ไม่มีเสียงหรือเสียงเงียบสนิท กรุณาตรวจสอบไฟล์"
                      : `เสียงต้นฉบับเบาผิดปกติ (พีค ${peakDb ?? "?"} dBFS) แนะนำให้ตรวจสอบไฟล์ต้นฉบับ`
                  }
                  className="absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-md bg-warn-tint px-1.5 py-0.5 text-xs font-medium text-warn"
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
                    "absolute left-1.5 top-[calc(50%-1.25rem)] grid h-8 w-10 place-items-center rounded-full shadow-raise transition-opacity pointer-coarse:size-9 mouse:w-8",
                    a.userPrompt ? "bg-ed-accent text-white" : "bg-white text-ed-text hover:bg-raise-hover",
                    !a.userPrompt && "mouse:opacity-0 mouse:focus-visible:opacity-100 mouse:group-hover:opacity-100",
                  )}
                >
                  <MessageSquareText size={14} />
                </button>
              )}
              <button
                type="button"
                aria-label={`เพิ่ม ${a.name} ลงไทม์ไลน์`}
                onClick={() => (layer ? addAssetAsLayer(a) : addAssetToTimeline(a))}
                className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-ed-text text-white shadow-raise transition-opacity hover:bg-n-700 pointer-coarse:size-9 mouse:opacity-0 mouse:focus-visible:opacity-100 mouse:group-hover:opacity-100"
              >
                <Plus size={16} />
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
      <PanelTitle hint="กดเพื่อเพิ่มที่หัวอ่าน แล้วแก้ข้อความในแผงปรับแต่ง">ข้อความ</PanelTitle>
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
                  className="grid h-14 place-items-center overflow-hidden rounded-xl bg-n-700 px-2 transition-colors hover:bg-n-800"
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
      <PanelTitle hint="ซับไทยตัดบรรทัดตามคำ ไม่ตัดกลางคำ เน้นคำสำคัญเป็นสีได้">ซับ</PanelTitle>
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
                className="grid h-12 place-items-center overflow-hidden rounded-xl bg-n-700 transition-colors hover:bg-n-800"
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
}

const soundLength = (it: LibraryItem) => (it.kind === "music" ? fmtTime(it.duration) : `${it.duration.toFixed(1)} วิ`);

function LibraryTab({ kind, builtIn }: { kind: SoundKind; builtIn: LibraryItem[] }) {
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setAsked(needle), 280);
    return () => clearTimeout(t);
  }, [needle]);
  const { data, error, loading, reload, more } = useSounds(kind, asked, category);
  const sounds = error ? undefined : data?.items;
  // rows of the search before are no answer to this one
  const stale = loading || asked !== needle;
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => stopPreview, []);

  const labels = SOUND_CATEGORIES[kind];
  const own = useMemo(
    () =>
      // `haystack`: lower-cased text the search box matches
      builtIn.map((item): SoundRow & { haystack: string } => {
        const cat = BUILT_IN_CATEGORY[item.meta?.category ?? item.id] ?? "";
        return { item, category: cat, note: item.use.replace(" · ", ", "), haystack: `${item.label} ${item.use} ${item.tags.join(" ")}`.toLowerCase() };
      }),
    [builtIn],
  );
  const online = useMemo(
    () =>
      (sounds ?? []).map((s): SoundRow => ({
        item: soundToItem(s),
        category: s.category,
        note: [labels[s.category], s.author, s.sourceName, s.licence].filter(Boolean).join(", "),
      })),
    [sounds, labels],
  );

  const used = Object.keys(labels).filter((k) => own.some((r) => r.category === k) || data?.categories?.includes(k));
  // the ones in the app are searched here, the library by the server
  const ownShown = own.filter((r) => (!category || r.category === category) && (!needle || r.haystack.includes(needle)));
  const shown: SoundRow[] = [...ownShown, ...online];
  const total = ownShown.length + (data?.total ?? 0);

  const toggle = (it: LibraryItem) => setPlaying(previewSound(it.url, () => setPlaying((p) => (p === it.id ? null : p))) ? it.id : null);

  return (
    <div>
      <div className="px-4">
        <label className="flex h-10 items-center gap-2 rounded-full bg-n-100 px-3.5 ring-1 ring-transparent focus-within:bg-white focus-within:ring-ed-accent pointer-coarse:h-11">
          <Search size={14} className="shrink-0 text-ed-muted" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={kind === "music" ? "ค้นหาเพลง เช่น ชิล, piano" : "ค้นหาเสียง เช่น ป๊อป, coin"}
            aria-label={kind === "music" ? "ค้นหาเพลง" : "ค้นหาเสียงเอฟเฟกต์"}
            className="min-w-0 flex-1 bg-transparent text-xs text-ed-text outline-none placeholder:text-n-600"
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
      {data && !stale && shown.length > 0 && (
        <p role="status" className="tnum mt-3 px-4 text-xs text-ed-muted">
          {total.toLocaleString("th-TH")} เสียง
        </p>
      )}
      <ul className={cx("mt-2 px-2 pb-3 transition-opacity", stale && sounds && "opacity-60")}>
        {shown.map(({ item: it, note }) => (
          <li
            key={it.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("application/x-edity-library", it.id)}
            className="flex cursor-grab items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-n-100"
          >
            <button
              type="button"
              aria-label={playing === it.id ? `หยุด ${it.label}` : `ฟังตัวอย่าง ${it.label}`}
              aria-pressed={playing === it.id}
              onClick={() => toggle(it)}
              className={cx(
                "grid size-9 shrink-0 place-items-center rounded-full transition-colors pointer-coarse:size-11",
                playing === it.id ? "bg-ed-text text-white" : "bg-tr-sound text-sky-ink hover:bg-sky-2",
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
              className="grid size-8 shrink-0 place-items-center rounded-full text-ed-text transition-colors hover:bg-ed-text hover:text-white pointer-coarse:size-11"
            >
              <Plus size={17} />
            </button>
          </li>
        ))}
      </ul>
      <div className="px-4 pb-5 text-xs leading-relaxed text-ed-muted">
        {data && !stale && <LoadMore small more={{ ...more, shown: shown.length, total }} unit="เสียง" className="!mt-0 mb-3" />}
        {shown.length === 0 && !stale && (sounds || error) && <p>ไม่พบเสียงที่ตรงกับที่ค้นหา ลองคำอื่นหรือเลือกหมวดอื่น</p>}
        {!sounds && !error && (
          <p className="flex items-center gap-2">
            <Loader2 size={12} className="animate-spin" aria-hidden /> กำลังโหลดคลังเสียงเพิ่มเติม
          </p>
        )}
        {error && (
          <p>
            โหลดคลังเสียงเพิ่มเติมไม่ได้ ตอนนี้แสดงเฉพาะเสียงที่มากับแอป{" "}
            <button type="button" onClick={reload} className="font-medium text-ed-accent underline underline-offset-2">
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
          <button key={e} type="button" onClick={() => addSticker(e)} className="grid aspect-square place-items-center rounded-xl bg-n-100 text-2xl transition-colors hover:bg-n-200">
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
          <button key={k} type="button" onClick={() => addEffect(k)} className="min-h-12 rounded-2xl bg-n-100 px-3 py-2.5 text-xs text-ed-text transition-colors hover:bg-n-200">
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
            className="min-h-12 rounded-2xl bg-n-100 px-3 py-2.5 text-xs text-ed-text transition-colors hover:bg-n-200"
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
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const time = useEditor((s) => s.currentTime);
  // the picture the looks are shown on: the picked one, else the one under the playhead, the way the phones do it
  const shown = useMemo(() => {
    const media = project.clips.filter((c): c is VideoClip | ImageClip => c.type === "video" || c.type === "image");
    const picked = media.find((c) => selection.includes(c.id));
    if (picked) return picked;
    const there = media.filter((c) => c.start <= time && time < c.start + c.duration);
    return there.find((c) => c.trackId === mainTrack(project).id) ?? there[0] ?? media[0];
  }, [project, selection, time]);
  const samples = useLookSamples(shown, shown && project.assets.find((a) => a.id === shown.assetId), time);
  const now = shown?.filter.preset || "none";
  return (
    <div>
      <PanelTitle hint={hasSel ? "ใช้กับคลิปที่เลือก" : "ยังไม่ได้เลือกคลิป จะใช้กับวิดีโอทั้งหมด"}>ฟิลเตอร์</PanelTitle>
      <div className="grid grid-cols-2 gap-2 px-4 pb-4">
        {Object.entries(FILTER_PRESETS).map(([id, f]) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === now}
            onClick={() => applyFilter(id, !hasSel)}
            className="rounded-2xl bg-n-100 p-1.5 text-left transition-colors hover:bg-n-200"
          >
            <span className={cx("block aspect-[1.15] overflow-hidden rounded-xl bg-n-200 ring-2", id === now ? "ring-ed-text" : "ring-transparent")}>
              {/* a picture made in this page: nothing for the image service to resize */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {samples[id] && <img src={samples[id]} alt="" className="size-full object-cover" />}
            </span>
            <span className="block px-1.5 pt-1.5 text-xs font-medium text-ed-text">{f.label}</span>
            <span className="block px-1.5 pb-1 pt-0.5 text-xs leading-snug text-ed-muted">{f.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
