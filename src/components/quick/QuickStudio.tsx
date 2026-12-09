"use client";

/**
 * The "no-wall" entry point: upload → say what you want → get a finished video.
 * Built for creators who bounce off a full editor UI. Everything it produces lives in the
 * same editor store, so "แก้ไขใน Editor" opens the exact same project (with chat history).
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Clapperboard,
  Download,
  Film,
  LoaderCircle,
  PencilLine,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  TriangleAlert,
  UploadCloud,
  X,
} from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { createProject } from "@/lib/editor/ops";
import { ASPECT_SIZES } from "@/lib/editor/types";
import { saveProject } from "@/lib/editor/persist";
import { checkFileAudioHealth } from "@/lib/editor/audio-analysis";
import { clearChat, sendToAI, skipClarifyWithDefaults, stopAI, submitClarify, useAIChat } from "@/lib/ai/chat-store";
import { ClarifyCards } from "@/components/ai/ClarifyCards";
import { resetAIMemory, type AIRunResult, type StepId, type StepState } from "@/lib/ai/pipeline-client";
import { STYLE_PRESETS, type StylePreset } from "@/lib/ai/contracts";
import { BRAND } from "@/lib/brand";

type Phase = "compose" | "working" | "rendering" | "done" | "revising" | "error";
type Platform = "tiktok" | "lemon8";

const VIBES: { id: StylePreset | null; label: string }[] = [
  { id: null, label: "อัตโนมัติ" },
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

const EXAMPLES = [
  "ตัดต่อคลิปรีวิวน้ำหอมอันนี้ให้ดูน่าสนใจหน่อย สำหรับวัยรุ่นที่ชอบน้ำหอม",
  "ทำคลิปขายของ ใส่ราคา 290 บาท แล้วปิดท้ายด้วยกดตะกร้า",
  "ตัดเอ่อ อ่า กับช่วงเงียบออก ใส่ซับให้อ่านง่าย",
];

const FIXES = ["ซับใหญ่ขึ้นอีกนิด", "เฮดไลน์เล็กลง ขยับมาตรงกลาง", "เพลงเบาลงหน่อย", "ขอสั้นลงเหลือ 30 วิ"];

const WEIGHTS: Partial<Record<StepId, number>> = { signals: 5, refine: 10, analyze: 38, clarify: 12, plan: 15, review: 15, apply: 5, revise: 60 };

type Picked = {
  id: number;
  file: File;
  url: string;
  duration?: number;
  audioCheck?: "checking" | "ok" | "no-audio" | "too-quiet";
  peakDb?: number;
};

export function QuickStudio() {
  const router = useRouter();
  const [files, setFiles] = useState<Picked[]>([]);
  const [text, setText] = useState("");
  const [vibe, setVibe] = useState<StylePreset | null>(null);
  const [platform, setPlatform] = useState<Platform>("tiktok");
  const [length, setLength] = useState(0);
  const [phase, setPhase] = useState<Phase>("compose");
  const [error, setError] = useState<string | null>(null);
  const [render, setRender] = useState({ p: 0, label: "" });
  const [video, setVideo] = useState<{ url: string; ext: string; size: number; name: string } | null>(null);
  const [result, setResult] = useState<AIRunResult | null>(null);
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [fix, setFix] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(1);
  const renderAbort = useRef<AbortController | null>(null);

  const msgs = useAIChat((s) => s.msgs);
  const pendingClarify = useAIChat((s) => s.pendingClarify);
  const lastAssistant = [...msgs].reverse().find((m) => m.role === "assistant");
  const steps: StepState[] = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.steps : [];
  const thumb = useEditor((s) => s.project.assets.find((a) => a.kind === "video")?.thumbnail);
  const aspect = useEditor((s) => s.project.aspectRatio);

  const overlay = phase !== "compose";

  // lock page scroll + warn before leaving while the AI works
  useEffect(() => {
    if (!overlay) return;
    document.body.style.overflow = "hidden";
    const busy = phase === "working" || phase === "rendering" || phase === "revising";
    const onLeave = (e: BeforeUnloadEvent) => {
      if (busy) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [overlay, phase]);

  useEffect(() => {
    if (phase !== "working" && phase !== "rendering" && phase !== "revising") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const addFiles = (list: FileList | File[]) => {
    const vids = Array.from(list).filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
    if (!vids.length) return;
    const added: Picked[] = vids.map((file) => ({
      id: idRef.current++,
      file,
      url: URL.createObjectURL(file),
      audioCheck: "checking",
    }));
    setFiles((cur) => [...cur, ...added].slice(0, 6));
    setNudge(false);
    // Run a quick background audio-health check so broken/silent source files are flagged upfront
    for (const item of added) {
      void checkFileAudioHealth(item.file)
        .then((res) => {
          setFiles((cur) =>
            cur.map((x) =>
              x.id === item.id ? { ...x, audioCheck: res.audioIssue ?? "ok", peakDb: res.peakDb } : x,
            ),
          );
        })
        .catch(() => {
          setFiles((cur) => cur.map((x) => (x.id === item.id ? { ...x, audioCheck: "ok" } : x)));
        });
    }
  };
  const removeFile = (id: number) =>
    setFiles((cur) => {
      const f = cur.find((x) => x.id === id);
      if (f) URL.revokeObjectURL(f.url);
      return cur.filter((x) => x.id !== id);
    });

  const totalDur = files.reduce((s, f) => s + (f.duration ?? 0), 0);

  const buildPrompt = () => {
    const lines = [text.trim() || "ตัดต่อคลิปนี้ให้น่าดู พร้อมโพสต์"];
    lines.push(platform === "lemon8" ? "แพลตฟอร์ม: Lemon8 (อัตราส่วน 3:4)" : "แพลตฟอร์ม: TikTok / Reels (อัตราส่วน 9:16)");
    if (vibe) lines.push(`สไตล์ที่เลือก: ${vibe} — ${STYLE_PRESETS[vibe]}`);
    if (length) lines.push(`ความยาวเป้าหมาย: ประมาณ ${length} วินาที`);
    return lines.join("\n");
  };

  const renderVideo = async () => {
    setPhase("rendering");
    setRender({ p: 0, label: "เตรียมเรนเดอร์…" });
    const [{ exportProject }, { FONT_FAMILIES, ensureVideoFonts }] = await Promise.all([import("@/lib/editor/export"), import("@/components/editor/fonts-client")]);
    await ensureVideoFonts();
    const p = useEditor.getState().project;
    const size = ASPECT_SIZES[p.aspectRatio];
    const ac = new AbortController();
    renderAbort.current = ac;
    const r = await exportProject(p, { width: size.w, height: size.h, fps: 30, quality: "high" }, FONT_FAMILIES, (x, label) => setRender({ p: x, label }), ac.signal);
    renderAbort.current = null;
    setVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return { url: URL.createObjectURL(r.blob), ext: r.ext, size: r.blob.size, name: `edity-${Date.now().toString(36)}.${r.ext}` };
    });
    saveProject(p);
    setPhase("done");
  };

  const fail = (e: unknown) => {
    const err = e as Error;
    if (err?.name === "AbortError") {
      setPhase(video ? "done" : "compose");
      return;
    }
    setError(err?.message || String(e));
    setPhase("error");
  };

  const start = async () => {
    if (!files.length) {
      setNudge(true);
      inputRef.current?.click();
      return;
    }
    setError(null);
    setResult(null);
    setLastReply(null);
    setVideo(null);
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase("working");
    try {
      const ed = useEditor.getState();
      ed.setPlaying(false);
      ed.replaceProject({ ...createProject(files[0].file.name.replace(/\.[^.]+$/, "") || "คลิปใหม่"), aspectRatio: platform === "lemon8" ? "3:4" : "9:16" });
      resetAIMemory();
      clearChat();
      const { importFiles } = await import("@/components/editor/actions");
      const errs = await importFiles(files.map((f) => f.file), { addToTimeline: true });
      if (!useEditor.getState().project.assets.some((a) => a.kind === "video")) throw new Error(errs[0] ?? "อ่านไฟล์วิดีโอไม่ได้");
      const res = await sendToAI(text.trim() || "ตัดต่อคลิปนี้ให้น่าดู พร้อมโพสต์", { prompt: buildPrompt() });
      if (!res) {
        setPhase("compose");
        return;
      }
      setResult(res);
      await renderVideo();
    } catch (e) {
      fail(e);
    }
  };

  /** `full` = redo the whole edit with Gemini (used after a busy-server fallback) */
  const revise = async (request: string, full = false) => {
    if (!request.trim()) return;
    setFix("");
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase("revising");
    try {
      const res = await sendToAI(request, full ? { prompt: buildPrompt(), full: true } : {});
      if (!res) {
        setPhase("done");
        return;
      }
      if (res.kind === "edit") setResult(res);
      setLastReply(res.kind === "patch" ? res.reply : res.script.summary);
      await renderVideo();
    } catch (e) {
      fail(e);
    }
  };

  const cancel = () => {
    stopAI();
    renderAbort.current?.abort();
  };

  const reset = () => {
    cancel();
    setPhase("compose");
    setVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setResult(null);
    setError(null);
  };

  /* ---------------- progress ---------------- */
  const weightTotal = steps.reduce((s, x) => s + (WEIGHTS[x.id] ?? 0), 0) || 1;
  const aiProgress =
    steps.reduce((s, x) => {
      const w = WEIGHTS[x.id] ?? 0;
      if (x.status === "done" || x.status === "skipped") return s + w;
      if (x.status === "running") return s + w * (x.progress ? 0.1 + (0.9 * x.progress.done) / Math.max(1, x.progress.total) : 0.35);
      return s;
    }, 0) / weightTotal;
  const overall = phase === "rendering" ? 0.85 + 0.15 * render.p : phase === "done" ? 1 : 0.85 * aiProgress;
  const running = steps.find((s) => s.status === "running");
  const elapsed = Math.max(0, Math.round((now - startedAt) / 1000));
  const statusLine =
    phase === "rendering"
      ? "กำลังสร้างไฟล์วิดีโอความละเอียดสูง…"
      : running?.id === "plan" || running?.id === "review" || running?.id === "apply"
        ? "กำลังจัดจังหวะและตัดต่อคลิป…"
        : "กำลังเตรียมและวิเคราะห์คลิปของคุณ…";

  return (
    <>
      {/* ---------------- COMPOSE (page hero) ---------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-48 left-1/2 h-[560px] w-[1000px] -translate-x-1/2 rounded-full bg-gradient-to-br from-lime/40 via-pink/40 to-sky/50 blur-3xl" />
        <div className="relative mx-auto max-w-3xl px-4 pb-16 pt-10 text-center md:pt-16">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/80 px-3 py-1 text-xs font-medium text-ink-2">
            ฟรี · ไม่ต้องติดตั้ง · ไม่มีลายน้ำ
          </span>
          <h1 className="mt-4 text-[2.1rem] font-extrabold leading-[1.15] tracking-tight md:text-6xl">
            อัปคลิป พิมพ์บอก
            <br />
            <span className="relative inline-block">
              ได้คลิปพร้อมโพสต์
              <span className="absolute -bottom-1 left-0 -z-10 h-3 w-full rounded bg-lime md:h-4" />
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-2 md:text-lg">AI ตัดเงียบ ใส่ซับไทย เฮดไลน์ เพลง และเอฟเฟกต์ให้เหมือนมือตัดต่อ ไม่ต้องเปิดโปรแกรมตัดต่อเลย</p>

          <div className="mt-8 rounded-[1.75rem] border border-line bg-white p-3 text-left shadow-[0_20px_60px_-20px_rgba(20,20,30,0.25)] md:p-4">
            {/* upload */}
            <input
              ref={inputRef}
              type="file"
              accept="video/*,.mov,.mp4,.m4v,.webm"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {files.length === 0 ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  addFiles(e.dataTransfer.files);
                }}
                className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 transition md:py-10 ${
                  dragOver ? "border-lime-deep bg-lime/20" : nudge ? "animate-pulse border-pink bg-pink/10" : "border-line bg-paper hover:border-lime-deep hover:bg-lime/10"
                }`}
              >
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-lime">
                  <UploadCloud size={24} />
                </span>
                <span className="text-base font-bold">แตะเพื่อเลือกคลิป หรือลากมาวาง</span>
                <span className="text-xs text-ink-2">MP4 / MOV · ถ่ายแนวตั้งดีที่สุด · หลายคลิปได้ (เรียงตามลำดับ)</span>
              </button>
            ) : (
              <div
                className="flex gap-2 overflow-x-auto rounded-2xl bg-paper p-2"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(e.dataTransfer.files);
                }}
              >
                {files.map((f, i) => (
                  <div key={f.id} className="relative h-28 w-[4.5rem] shrink-0 overflow-hidden rounded-xl bg-ink">
                    <video
                      src={`${f.url}#t=0.5`}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                      onLoadedMetadata={(e) => {
                        const d = e.currentTarget.duration;
                        setFiles((cur) => cur.map((x) => (x.id === f.id ? { ...x, duration: Number.isFinite(d) ? d : undefined } : x)));
                      }}
                    />
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] font-bold text-white">{i + 1}</span>
                    {f.duration && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">{fmt(f.duration)}</span>}
                    {(f.audioCheck === "no-audio" || f.audioCheck === "too-quiet") && (
                      <span
                        title={f.audioCheck === "no-audio" ? "ไฟล์นี้ไม่มีเสียง" : `เสียงต้นฉบับเบามาก (${f.peakDb ?? "?"} dBFS)`}
                        className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-amber-400 text-amber-950 shadow"
                      >
                        <TriangleAlert size={11} />
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`ลบ ${f.file.name}`}
                      onClick={() => removeFile(f.id)}
                      className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white hover:bg-black"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="grid h-28 w-[4.5rem] shrink-0 place-items-center rounded-xl border-2 border-dashed border-line text-ink-2 hover:border-lime-deep hover:text-ink"
                  aria-label="เพิ่มคลิป"
                >
                  <Plus size={20} />
                </button>
                <div className="flex min-w-0 flex-1 flex-col justify-center px-2 text-xs text-ink-2">
                  <p className="font-semibold text-ink">{files.length} คลิป · {fmt(totalDur)}</p>
                  <p>AI จะดูทุกคลิปแล้วตัดรวมเป็นคลิปเดียว</p>
                </div>
              </div>
            )}

            {/* source file audio health warning */}
            {files.some((f) => f.audioCheck === "no-audio" || f.audioCheck === "too-quiet") && (
              <div
                role="alert"
                className="mt-2.5 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
              >
                <TriangleAlert size={16} className="mt-0.5 shrink-0 text-amber-600" />
                <div className="space-y-1 leading-relaxed">
                  {files
                    .filter((f) => f.audioCheck === "no-audio" || f.audioCheck === "too-quiet")
                    .map((f) => (
                      <p key={f.id}>
                        {f.audioCheck === "no-audio" ? (
                          <>
                            <strong>ตรวจไม่พบเสียงในไฟล์ “{f.file.name}”</strong> — คลิปนี้ไม่มีเสียงหรือเสียงเงียบสนิท (อาจเกิดจากการอัดหน้าจอหรือปิดไมค์) AI จะไม่สามารถถอดเสียงพูดหรือตัดช่วงเงียบได้ กรุณาตรวจสอบไฟล์ต้นฉบับแล้วอัปโหลดใหม่
                          </>
                        ) : (
                          <>
                            <strong>เสียงในไฟล์ “{f.file.name}” เบาผิดปกติ ({f.peakDb ?? "?"} dBFS)</strong> — เสียงต้นฉบับเบามากจนเกือบไม่ได้ยิน (ปกติควรอยู่ที่ -15 ถึง -3 dBFS) อาจทำให้ตัดช่วงเงียบไม่ได้และเสียงเอฟเฟกต์ดังกลบเสียงพูด แนะนำให้ตรวจสอบไฟล์ต้นฉบับก่อนอัปโหลดใหม่
                          </>
                        )}
                      </p>
                    ))}
                </div>
              </div>
            )}

            {/* prompt */}
            <div className="mt-3 rounded-2xl border border-line px-3 pb-2 pt-3 focus-within:border-ink">
              <label htmlFor="quick-prompt" className="text-sm font-bold">
                อยากได้คลิปแบบไหน?
              </label>
              <textarea
                id="quick-prompt"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void start();
                }}
                rows={2}
                placeholder="เช่น ตัดรีวิวน้ำหอมให้น่าสนใจสำหรับวัยรุ่น เน้นว่ากลิ่นติดทน"
                className="mt-1 w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-ink-2/60"
              />
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setText(ex)} className="shrink-0 rounded-full bg-paper px-2.5 py-1 text-xs text-ink-2 hover:bg-lime/40 hover:text-ink">
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            {/* vibe */}
            <div className="mt-3">
              <p className="mb-1.5 px-1 text-xs font-semibold text-ink-2">สไตล์</p>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {VIBES.map((v) => (
                  <button
                    key={v.label}
                    type="button"
                    title={v.id ? STYLE_PRESETS[v.id] : "AI เลือกสไตล์จากคำสั่งและเนื้อหาคลิป"}
                    onClick={() => {
                      setVibe(v.id);
                      if (v.id === "lemon8-minimal") setPlatform("lemon8");
                    }}
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${vibe === v.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink"}`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
              <Segmented
                label="ลงที่"
                value={platform}
                onChange={setPlatform}
                options={[
                  { v: "tiktok", label: "TikTok / Reels" },
                  { v: "lemon8", label: "Lemon8" },
                ]}
              />
              <Segmented label="ความยาว" value={length} onChange={setLength} options={LENGTHS.map((l) => ({ v: l.v, label: l.label }))} />
            </div>

            <button
              type="button"
              onClick={() => void start()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-4 text-lg font-bold text-white shadow-lg transition hover:bg-black active:scale-[0.99]"
            >
              <Sparkles size={20} className="text-lime" /> ให้ AI ตัดต่อเลย
            </button>
            <p className="mt-2 text-center text-[11px] text-ink-2">คลิปใช้เพื่อให้ AI วิเคราะห์เท่านั้น · ได้ไฟล์ MP4 ไม่มีลายน้ำ · แก้ต่อได้ทุกจุด</p>
          </div>
        </div>
      </section>

      {/* ---------------- FOCUSED FLOW (overlay) ---------------- */}
      {overlay && (
        <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper text-ink" role="dialog" aria-modal aria-label="AI กำลังตัดคลิป">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-line/70 px-4">
            <span className="flex items-center gap-2 font-extrabold">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-lime">
                <Clapperboard size={15} />
              </span>
              {BRAND.name}
            </span>
            {phase === "working" || phase === "rendering" ? (
              <button type="button" onClick={cancel} className="rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-black/5">
                ยกเลิก
              </button>
            ) : (
              <button type="button" onClick={reset} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-black/5">
                <RotateCcw size={14} /> เริ่มคลิปใหม่
              </button>
            )}
          </header>

          {(phase === "working" || (phase === "rendering" && !video)) && (
            pendingClarify ? (
              <div className="flex flex-1 items-start justify-center overflow-y-auto pb-10">
                <ClarifyCards request={pendingClarify} theme="light" onSubmit={submitClarify} onSkip={skipClarifyWithDefaults} />
              </div>
            ) : (
            <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-12">
              <div className="relative aspect-[9/16] w-44 overflow-hidden rounded-[1.6rem] border-[6px] border-ink bg-ink shadow-xl">
                {thumb ? <div className="h-full w-full bg-cover bg-center opacity-85" style={{ backgroundImage: `url(${thumb})` }} /> : <Film className="m-auto mt-24 text-white/40" />}
                <div className="scan absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-lime/45 to-transparent" />
              </div>
              <h2 className="mt-7 text-2xl font-extrabold tracking-tight">{phase === "rendering" ? "เกือบเสร็จแล้ว" : "กำลังตัดต่อคลิปของคุณ"}</h2>
              <p className="mt-1.5 text-center text-sm text-ink-2">{statusLine}</p>
              <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-black/10">
                <div className="h-full rounded-full bg-gradient-to-r from-lime-deep to-lime transition-[width] duration-700" style={{ width: `${Math.max(4, overall * 100)}%` }} />
              </div>
              <p className="mt-2.5 text-xs tabular-nums text-ink-2">
                {Math.round(overall * 100)}% · {fmt(elapsed)} · อย่าเพิ่งปิดหน้านี้นะครับ
              </p>
            </div>
            )
          )}

          {(phase === "done" || phase === "revising" || (phase === "rendering" && video)) && video && (
            <div className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 md:grid-cols-[minmax(0,420px)_1fr] md:py-10">
              <div className="relative mx-auto w-full max-w-[360px]">
                <div className="overflow-hidden rounded-[1.8rem] border-[8px] border-ink bg-ink shadow-2xl" style={{ aspectRatio: `${ASPECT_SIZES[aspect].w}/${ASPECT_SIZES[aspect].h}` }}>
                  <video key={video.url} src={video.url} controls playsInline autoPlay muted loop className="h-full w-full object-contain" />
                </div>
                {phase !== "done" && (
                  <div className="absolute inset-0 grid place-items-center rounded-[1.8rem] bg-black/55 p-6 text-center text-white backdrop-blur-[2px]">
                    <div>
                      <LoaderCircle className="mx-auto animate-spin text-lime" size={32} />
                      <p className="mt-3 font-bold">{phase === "rendering" ? `กำลังสร้างวิดีโอใหม่ ${Math.round(render.p * 100)}%` : "กำลังปรับแต่งคลิป…"}</p>
                      <p className="mt-1 text-xs tabular-nums text-white/60">{fmt(elapsed)}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col">
                <p className="text-xs font-semibold uppercase tracking-wider text-lime-deep">เสร็จเรียบร้อย</p>
                <h2 className="mt-1 text-2xl font-extrabold leading-snug md:text-3xl">คลิปพร้อมโพสต์แล้ว</h2>
                {lastReply ? (
                  <p className="mt-3 rounded-2xl bg-lime/30 px-4 py-3 text-[15px] leading-relaxed">{lastReply}</p>
                ) : (
                  result?.kind === "edit" && <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{result.script.summary}</p>
                )}
                {result?.kind === "edit" && result.preferences && (
                  <p className="mt-2 rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink-2">
                    <strong className="text-ink">ตามที่คุณเลือก:</strong> {result.preferences.summaryForUser}
                  </p>
                )}
                {result?.kind === "edit" && <Facts r={result} />}
                {result?.kind === "edit" && result.fallbacks.length > 0 && (
                  <div className="mt-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
                    <p className="font-semibold">
                      {result.fallbackReasons.some((x) => /หนาแน่น|high demand|503|429/i.test(x))
                        ? "ตอนนี้มีผู้ใช้งานจำนวนมาก ระบบจึงตัดแบบด่วนให้ก่อน"
                        : "บางส่วนยังไม่สมบูรณ์ ระบบจึงตัดแบบด่วนให้ก่อน"}
                    </p>
                    <p className="mt-0.5 text-sky-900/80">
                      จัดตัดต่อพื้นฐานให้เรียบร้อยแล้ว — ลองกดตัดใหม่อีกครั้งเพื่อให้ได้ผลที่ละเอียดขึ้น
                    </p>
                    <button
                      type="button"
                      disabled={phase !== "done"}
                      onClick={() => void revise(text.trim() || "ตัดต่อคลิปนี้ให้น่าดู พร้อมโพสต์", true)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-sky-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-950 disabled:opacity-40"
                    >
                      <RotateCcw size={13} /> ลองตัดใหม่อีกครั้ง
                    </button>
                  </div>
                )}
                {result?.kind === "edit" && result.warnings.length > 0 && (
                  <ul className="mt-3 space-y-1 rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-900">
                    {result.warnings.slice(0, 4).map((w, i) => (
                      <li key={i} className="flex gap-2">
                        <TriangleAlert size={15} className="mt-0.5 shrink-0" /> {w}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  <a
                    href={video.url}
                    download={video.name}
                    aria-disabled={phase !== "done"}
                    className={`flex items-center justify-center gap-2 rounded-2xl bg-ink py-3.5 font-bold text-white transition hover:bg-black ${phase !== "done" ? "pointer-events-none opacity-40" : ""}`}
                  >
                    <Download size={18} /> ดาวน์โหลดวิดีโอ
                  </a>
                  <button
                    type="button"
                    disabled={phase !== "done"}
                    onClick={() => router.push("/editor")}
                    className="flex items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-white py-3 font-bold transition hover:bg-lime/30 disabled:opacity-40"
                  >
                    <PencilLine size={18} /> แก้ไขละเอียดใน Editor
                  </button>
                </div>
                <p className="mt-1.5 text-center text-[11px] text-ink-2 sm:text-left">
                  {(video.size / 1024 / 1024).toFixed(1)} MB · {video.ext.toUpperCase()} · {ASPECT_SIZES[aspect].w}×{ASPECT_SIZES[aspect].h}
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void revise(fix);
                  }}
                  className="mt-6 rounded-2xl border border-line bg-white p-3"
                >
                  <label htmlFor="quick-fix" className="text-sm font-bold">
                    อยากแก้ตรงไหน บอก AI ได้เลย
                  </label>
                  <div className="mt-2 flex items-end gap-2">
                    <textarea
                      id="quick-fix"
                      value={fix}
                      onChange={(e) => setFix(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void revise(fix);
                        }
                      }}
                      disabled={phase !== "done"}
                      rows={2}
                      placeholder="เช่น ตัวหนังสือคำว่า น้ำหอมคุณภาพ ให้เล็กกว่านี้แล้วขยับมาตรงกลางหน่อย"
                      className="min-h-[48px] flex-1 resize-none bg-transparent text-[15px] outline-none placeholder:text-ink-2/60"
                    />
                    <button
                      type="submit"
                      disabled={phase !== "done" || !fix.trim()}
                      aria-label="ส่งให้ AI แก้"
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime text-ink transition hover:brightness-95 disabled:opacity-40"
                    >
                      <Send size={18} />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {FIXES.map((f) => (
                      <button key={f} type="button" disabled={phase !== "done"} onClick={() => void revise(f)} className="rounded-full bg-paper px-2.5 py-1 text-xs text-ink-2 hover:bg-lime/40 hover:text-ink disabled:opacity-40">
                        {f}
                      </button>
                    ))}
                  </div>
                </form>
              </div>
            </div>
          )}

          {phase === "error" && (
            <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-pink/60">
                <TriangleAlert size={26} />
              </span>
              <h2 className="mt-4 text-xl font-extrabold">ขออภัย ตัดคลิปไม่สำเร็จ</h2>
              <p className="mt-2 break-words text-sm text-ink-2">{error}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => void (video ? revise("ลองอีกครั้ง") : start())} className="rounded-2xl bg-ink px-5 py-3 font-bold text-white hover:bg-black">
                  ลองอีกครั้ง
                </button>
                <button type="button" onClick={() => router.push("/editor")} className="flex items-center gap-1.5 rounded-2xl border-2 border-ink px-5 py-3 font-bold hover:bg-lime/30">
                  เปิดใน Editor <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Facts({ r }: { r: Extract<AIRunResult, { kind: "edit" }> }) {
  const cut = r.stats.originalDuration - r.stats.finalDuration;
  const facts = [
    cut > 0.5 && `ตัดช่วงไม่จำเป็นออก ${cut.toFixed(1)} วิ`,
    `ยาว ${r.stats.finalDuration.toFixed(0)} วิ`,
    r.stats.captions > 0 && `ซับ ${r.stats.captions} บรรทัด`,
    r.stats.texts > 0 && `ข้อความ/เฮดไลน์ ${r.stats.texts}`,
    r.stats.music > 0 && "เพลงประกอบ",
    r.stats.sfx > 0 && `เสียงเอฟเฟกต์ ${r.stats.sfx}`,
    r.stats.zooms > 0 && `ซูมเน้น ${r.stats.zooms}`,
    r.stats.stickers + r.stats.effects > 0 && `สติกเกอร์/เอฟเฟกต์ ${r.stats.stickers + r.stats.effects}`,
  ].filter(Boolean) as string[];
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {facts.map((f) => (
        <span key={f} className="flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-xs font-medium">
          <Check size={12} className="text-lime-deep" strokeWidth={3} /> {f}
        </span>
      ))}
    </div>
  );
}

function Segmented<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { v: T; label: string }[] }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-semibold text-ink-2">{label}</span>
      <div className="flex rounded-full bg-paper p-0.5">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            onClick={() => onChange(o.v)}
            className={`rounded-full px-2.5 py-1 text-xs transition ${value === o.v ? "bg-white font-semibold shadow-sm" : "text-ink-2 hover:text-ink"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}
