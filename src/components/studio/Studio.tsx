"use client";

/**
 * /studio: desk → Edity reads the reference (notes stick as traits arrive) → optional
 * questions → edit + render → result with download, editor hand-off and fix requests.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, LoaderCircle, PencilLine, RotateCcw, Send, TriangleAlert } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { createProject } from "@/lib/editor/ops";
import { ASPECT_SIZES } from "@/lib/editor/types";
import { saveProject } from "@/lib/editor/persist";
import { clearChat, sendToAI, skipClarifyWithDefaults, stopAI, submitClarify, useAIChat } from "@/lib/ai/chat-store";
import { resetAIMemory, type AIRunResult, type StepId, type StepState, type StyleReference } from "@/lib/ai/pipeline-client";
import { STYLE_PRESETS, type StylePreset } from "@/lib/ai/contracts";
import { styleHighlights, type StyleDNA } from "@/lib/ai/reference";
import { loadMemory, rememberStyle, useSession } from "@/lib/api/session";
import type { StyleProfile } from "@/lib/api/types";
import { useIntake, type DeskMode, type Intake } from "@/lib/studio/intake";
import { cn } from "@/lib/util/format";
import { ClarifyCards } from "@/components/ai/ClarifyCards";
import { Note } from "@/components/ui/Note";
import { Phone } from "@/components/ui/Phone";
import { Mark } from "@/components/ui/Marks";
import { Button, buttonClass } from "@/components/ui/Button";
import { DemoSignIn } from "@/components/shell/DemoSignIn";
import { StyleDesk } from "./StyleDesk";

type Phase = "compose" | "working" | "rendering" | "done" | "revising" | "error";
type Platform = "tiktok" | "lemon8";

const VIBES: { id: StylePreset | null; label: string }[] = [
  { id: null, label: "ให้ Edity เลือก" },
  { id: "kol-review", label: "ป้ายยา KOL" },
  { id: "tiktok-shop", label: "ขายของ TikTok Shop" },
  { id: "beauty-glam", label: "บิวตี้หรู" },
  { id: "teen-fast", label: "วัยรุ่นเร็ว" },
  { id: "honest-review", label: "รีวิวจริงใจ" },
  { id: "lemon8-minimal", label: "Lemon8 มินิมอล" },
];
const LENGTHS = [
  { v: 0, label: "ตามเนื้อหา" },
  { v: 15, label: "15 วิ" },
  { v: 30, label: "30 วิ" },
  { v: 60, label: "60 วิ" },
];
const FIXES = ["ซับใหญ่ขึ้นอีกนิด", "เฮดไลน์เล็กลง ขยับมาตรงกลาง", "เพลงเบาลงหน่อย", "ขอสั้นลงเหลือ 30 วิ"];
const WEIGHTS: Partial<Record<StepId, number>> = { signals: 5, style: 18, refine: 8, analyze: 34, clarify: 10, plan: 14, review: 12, apply: 4, revise: 60 };

export function Studio() {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const [savedRaw, setSaved] = useState<StyleProfile[]>([]);
  const [platform, setPlatform] = useState<Platform>("tiktok");
  const [length, setLength] = useState(0);
  const [vibe, setVibe] = useState<StylePreset | null>(null);

  const [phase, setPhase] = useState<Phase>("compose");
  const [intake, setIntake] = useState<Intake | null>(null);
  const [refUrl, setRefUrl] = useState<string | null>(null);
  const [style, setStyle] = useState<StyleDNA | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [render, setRender] = useState({ p: 0, label: "" });
  const [video, setVideo] = useState<{ url: string; ext: string; size: number; name: string } | null>(null);
  const [result, setResult] = useState<AIRunResult | null>(null);
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [fix, setFix] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const renderAbort = useRef<AbortController | null>(null);

  const msgs = useAIChat((s) => s.msgs);
  const pendingClarify = useAIChat((s) => s.pendingClarify);
  const lastAssistant = [...msgs].reverse().find((m) => m.role === "assistant");
  const steps: StepState[] = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.steps : [];
  const thumb = useEditor((s) => s.project.assets.find((a) => a.kind === "video")?.thumbnail);
  const saved = user ? savedRaw : [];
  const aspect = useEditor((s) => s.project.aspectRatio);

  // styles the signed-in user saved before
  useEffect(() => {
    if (!user) return;
    let live = true;
    loadMemory()
      .then((m) => live && setSaved(m.styles))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [user]);

  // files handed over from the home desk
  useEffect(() => {
    const i = useIntake.getState().take();
    if (i) void start(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const busy = phase === "working" || phase === "rendering" || phase === "revising";
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => {
      clearInterval(t);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [phase]);

  useEffect(() => () => void (refUrl && URL.revokeObjectURL(refUrl)), [refUrl]);

  const briefPrompt = (text: string) => {
    const lines = [text];
    lines.push(platform === "lemon8" ? "แพลตฟอร์ม: Lemon8 (อัตราส่วน 3:4)" : "แพลตฟอร์ม: TikTok / Reels (อัตราส่วน 9:16)");
    if (vibe) lines.push(`สไตล์ที่เลือก: ${vibe} — ${STYLE_PRESETS[vibe]}`);
    if (length) lines.push(`ความยาวเป้าหมาย: ประมาณ ${length} วินาที`);
    return lines.join("\n");
  };

  const renderVideo = async () => {
    setPhase("rendering");
    setRender({ p: 0, label: "เตรียมเรนเดอร์" });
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

  async function start(i: Intake) {
    setIntake(i);
    setError(null);
    setResult(null);
    setLastReply(null);
    setStyle(null);
    setVideo(null);
    setRefUrl(i.reference ? URL.createObjectURL(i.reference) : null);
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase("working");
    window.scrollTo({ top: 0 });
    try {
      const savedStyle = i.savedStyleId ? saved.find((x) => x.id === i.savedStyleId) : undefined;
      if (savedStyle) setStyle(savedStyle.dna);
      const ed = useEditor.getState();
      ed.setPlaying(false);
      ed.replaceProject({
        ...createProject(i.footage[0].name.replace(/\.[^.]+$/, "") || "คลิปใหม่"),
        aspectRatio: platform === "lemon8" ? "3:4" : "9:16",
      });
      resetAIMemory();
      clearChat();
      const { importFiles } = await import("@/components/editor/actions");
      const errs = await importFiles(i.footage, { addToTimeline: true });
      if (!useEditor.getState().project.assets.some((a) => a.kind === "video")) throw new Error(errs[0] ?? "อ่านไฟล์วิดีโอไม่ได้");

      let reference: StyleReference | undefined;
      if (i.mode === "reference") {
        if (savedStyle) reference = { kind: "saved", dna: savedStyle.dna, name: savedStyle.name };
        else if (i.reference) reference = { kind: "file", file: i.reference, duration: await probeDuration(i.reference) };
      }
      const display = i.brief || (reference ? "ตัดตามสไตล์คลิปตัวอย่างของฉัน" : "ตัดต่อคลิปนี้ให้พร้อมโพสต์");
      // reference with no brief: no questions, straight to editing in that style
      const prompt = reference ? (i.brief ? briefPrompt(i.brief) : "") : briefPrompt(i.brief);
      const res = await sendToAI(display, { prompt, reference, onStyle: setStyle });
      if (!res) {
        setPhase("compose");
        return;
      }
      setResult(res);
      if (res.kind === "edit" && res.style) setStyle(res.style);
      await renderVideo();
    } catch (e) {
      fail(e);
    }
  }

  const revise = async (request: string, full = false) => {
    if (!request.trim()) return;
    setFix("");
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase("revising");
    try {
      const res = await sendToAI(request, full ? { prompt: briefPrompt(intake?.brief || "ตัดต่อคลิปนี้ให้พร้อมโพสต์"), full: true } : {});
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
    setStyle(null);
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
  const elapsed = Math.max(0, Math.round((now - startedAt) / 1000));

  /* ---------------- compose ---------------- */
  if (phase === "compose")
    return (
      <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
        <h1 className="text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.4rem]">ตัดคลิปใหม่</h1>
        <p className="mt-2 max-w-[60ch] text-ink-2">
          ส่งคลิปที่คุณเคยตัดให้ Edity ดูเป็นตัวอย่าง หรือพิมพ์บอกเองก็ได้ ผลลัพธ์เปิดแก้ต่อใน Editor ได้ทุกชิ้น
        </p>
        <div className="mt-7">
          <StyleDesk
            compact
            onSubmit={(i) => void start(i)}
            saved={saved.map((x) => ({ id: x.id, name: x.name, notes: styleHighlights(x.dna) }))}
            extra={(mode) => <Options mode={mode} platform={platform} setPlatform={setPlatform} length={length} setLength={setLength} vibe={vibe} setVibe={setVibe} />}
          />
        </div>
        {!user && (
          <p className="mt-8 max-w-[62ch] border-t border-line-2 pt-5 text-[14px] text-ink-2">
            <Link href="/login?next=/studio" className="font-medium text-sky-deep hover:underline">
              เข้าสู่ระบบ
            </Link>{" "}
            แล้ว Edity จะจำสไตล์จากคลิปตัวอย่างและสิ่งที่คุณขอแก้ไว้ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ
          </p>
        )}
      </div>
    );

  /* ---------------- error ---------------- */
  if (phase === "error")
    return (
      <div className="mx-auto max-w-[560px] px-4 py-20 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-bad-tint text-bad">
          <TriangleAlert size={22} />
        </span>
        <h1 className="mt-4 text-2xl font-bold">ตัดคลิปไม่สำเร็จ</h1>
        <p className="mt-2 break-words text-ink-2">{error}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => void (video ? revise("ลองอีกครั้ง") : intake ? start(intake) : reset())}>ลองอีกครั้ง</Button>
          <Button variant="line" onClick={reset}>
            กลับไปเลือกไฟล์
          </Button>
          <Button variant="quiet" onClick={() => router.push("/editor")}>
            เปิดใน Editor
          </Button>
        </div>
      </div>
    );

  const usingReference = intake?.mode === "reference";
  const notes = style ? styleHighlights(style) : [];

  /* ---------------- working / rendering (before the first video) ---------------- */
  if (!video)
    return (
      <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-8 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-[1.7rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.1rem]">
            {phase === "rendering" ? "เกือบเสร็จแล้ว กำลังสร้างไฟล์วิดีโอ" : pendingClarify ? "ขอถามก่อนตัด" : usingReference ? "Edity กำลังดูคลิปของคุณ" : "Edity กำลังตัดคลิป"}
          </h1>
          <button type="button" onClick={cancel} className="rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-n-100 hover:text-ink">
            ยกเลิก
          </button>
        </div>

        {pendingClarify ? (
          <div className="-mx-4 mt-2">
            <ClarifyCards request={pendingClarify} theme="light" onSubmit={submitClarify} onSkip={skipClarifyWithDefaults} />
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-2 gap-x-5 gap-y-7 md:grid-cols-[minmax(140px,190px)_minmax(200px,240px)_minmax(140px,190px)_minmax(0,1fr)] md:gap-x-7">
            {/* reference (or the brief) */}
            {usingReference ? (
              <Phone label={<span className="text-[13px] font-semibold">{intake?.savedStyleId ? "สไตล์ที่บันทึกไว้" : "คลิปที่คุณเคยตัด"}</span>}>
                {refUrl ? (
                  <video src={refUrl} muted loop autoPlay playsInline className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full flex-col justify-end bg-ink p-4 text-white">
                    <span className="text-lg font-semibold leading-snug">{saved.find((x) => x.id === intake?.savedStyleId)?.name ?? "สไตล์ของฉัน"}</span>
                  </div>
                )}
              </Phone>
            ) : (
              <div>
                <p className="mb-3 text-[13px] font-semibold">สิ่งที่คุณบอก</p>
                <Note tone="lime" tilt={-1} className="font-hand text-[17px] text-note-ink">
                  {intake?.brief}
                </Note>
              </div>
            )}

            {/* traits */}
            <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto">
              <p className="mb-3 text-[13px] font-medium text-ink-2">{usingReference ? (notes.length ? "Edity อ่านได้ว่า" : "กำลังอ่านสไตล์") : "สิ่งที่ Edity จะทำ"}</p>
              <ul className="flex gap-3 overflow-x-auto pb-2 pt-3 md:flex-col md:gap-4 md:overflow-visible">
                {usingReference && notes.length
                  ? notes.map((t, i) => (
                      <Note
                        as="li"
                        key={t}
                        tone={i % 3 === 1 ? "lime" : i % 3 === 2 ? "white" : "sky"}
                        tilt={[-1.4, 1.2, -0.7, 1.6, -1][i % 5]}
                        stick
                        delay={i * 140}
                        className="w-[170px] shrink-0 md:w-auto"
                        style={{ "--from-x": "-90px", "--from-y": "-14px", "--from-r": "-8deg" } as React.CSSProperties}
                      >
                        {t}
                      </Note>
                    ))
                  : (usingReference ? [0, 1, 2, 3] : [0, 1, 2]).map((i) => (
                      <li
                        key={i}
                        className="flex h-[58px] w-[170px] shrink-0 items-center gap-2 rounded-[6px] border border-dashed border-n-300 px-3 text-[13px] text-muted md:w-auto"
                      >
                        {!usingReference && ["ตัดช่วงเงียบ คำพูดซ้ำ", "ใส่ซับ เฮดไลน์ เพลง", "จัดจังหวะให้พร้อมโพสต์"][i]}
                      </li>
                    ))}
              </ul>
            </div>

            {/* footage being cut */}
            <Phone ratio={aspect === "3:4" ? "3/4" : "9/16"} label={<span className="text-[13px] font-semibold">ฟุตเทจใหม่</span>}>
              {thumb ? <div className="h-full w-full bg-cover bg-center opacity-90" style={{ backgroundImage: `url(${thumb})` }} /> : <div className="h-full w-full bg-n-800" />}
              <span aria-hidden className="read-sweep pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-sky/35 to-transparent" />
            </Phone>

            {/* steps */}
            <div className="col-span-2 md:col-span-1">
              <div className="flex items-baseline justify-between">
                <p className="text-[13px] font-medium text-ink-2">ขั้นตอน</p>
                <p className="tnum text-[13px] text-muted">
                  {Math.round(overall * 100)}% · {clock(elapsed)}
                </p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-n-100" role="progressbar" aria-valuenow={Math.round(overall * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="ความคืบหน้า">
                <div className="h-full rounded-full bg-sky-deep transition-[width] duration-700" style={{ width: `${Math.max(3, overall * 100)}%` }} />
              </div>
              <ol className="mt-4 space-y-2.5">
                {steps.map((s) => (
                  <StepRow key={s.id} s={s} />
                ))}
                {phase === "rendering" && <StepRow s={{ id: "render", label: render.label || "สร้างไฟล์วิดีโอ", status: "running", progress: { done: Math.round(render.p * 100), total: 100 } }} />}
              </ol>
              <p className="mt-5 text-[13px] text-muted">ใช้เวลาราว 1–3 นาที เปิดหน้านี้ค้างไว้ก่อนนะ</p>
            </div>
          </div>
        )}
      </div>
    );

  /* ---------------- result ---------------- */
  const busy = phase !== "done";
  return (
    <div className="mx-auto grid max-w-[1120px] grid-cols-[minmax(0,1fr)] gap-8 px-4 pb-10 pt-8 sm:px-6 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:gap-12 md:pt-10">
      <div className="relative mx-auto w-full max-w-[360px]">
        <div className="overflow-hidden rounded-[22px] bg-n-900 shadow-object ring-1 ring-ink/80" style={{ aspectRatio: `${ASPECT_SIZES[aspect].w}/${ASPECT_SIZES[aspect].h}` }}>
          <video key={video.url} src={video.url} controls playsInline autoPlay muted loop className="h-full w-full object-contain" />
        </div>
        {busy && (
          <div className="absolute inset-0 grid place-items-center rounded-[22px] bg-ink/60 p-6 text-center text-white">
            <div>
              <LoaderCircle className="mx-auto animate-spin" size={28} />
              <p className="mt-3 font-semibold">{phase === "rendering" ? `กำลังสร้างวิดีโอใหม่ ${Math.round(render.p * 100)}%` : "กำลังแก้ตามที่ขอ"}</p>
              <p className="tnum mt-1 text-xs text-white/70">{clock(elapsed)}</p>
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-[1.8rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.2rem]">คลิปพร้อมโพสต์แล้ว</h1>
          <button type="button" onClick={reset} className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-n-100 hover:text-ink">
            <RotateCcw size={14} /> คลิปใหม่
          </button>
        </div>
        <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-ink-2">{plain(lastReply ?? (result?.kind === "edit" ? result.script.summary : ""))}</p>

        {result?.kind === "edit" && <Facts r={result} />}

        <div className="mt-6 flex flex-wrap gap-2.5">
          <a href={video.url} download={video.name} aria-disabled={busy} className={cn(buttonClass("ink", "md"), busy && "pointer-events-none opacity-40")}>
            <Download size={17} /> ดาวน์โหลดวิดีโอ
          </a>
          <Button variant="line" disabled={busy} onClick={() => router.push("/editor")}>
            <PencilLine size={17} /> แก้ละเอียดใน Editor
          </Button>
        </div>
        <p className="tnum mt-2 text-[12px] text-muted">
          {(video.size / 1024 / 1024).toFixed(1)} MB · {video.ext.toUpperCase()} · {ASPECT_SIZES[aspect].w}×{ASPECT_SIZES[aspect].h}
        </p>

        {result?.kind === "edit" && result.fallbacks.length > 0 && (
          <div className="mt-5 rounded-[14px] bg-sky-tint px-4 py-3 text-[14px] text-sky-ink">
            <p className="font-semibold">
              {result.fallbackReasons.some((x) => /หนาแน่น|high demand|503|429/i.test(x)) ? "ตอนนี้คนใช้เยอะ Edity เลยตัดแบบด่วนให้ก่อน" : "บางขั้นตอนไม่สำเร็จ Edity เลยตัดแบบด่วนให้ก่อน"}
            </p>
            <button type="button" disabled={busy} onClick={() => void revise(intake?.brief || "ตัดต่อคลิปนี้ให้พร้อมโพสต์", true)} className="mt-1 font-medium underline disabled:opacity-40">
              ตัดใหม่อีกรอบให้ละเอียดขึ้น
            </button>
          </div>
        )}
        {result?.kind === "edit" && result.warnings.length > 0 && (
          <ul className="mt-4 space-y-1 text-[14px] text-ink-2">
            {result.warnings.slice(0, 4).map((w, i) => (
              <li key={i} className="flex gap-2">
                <TriangleAlert size={15} className="mt-1 shrink-0 text-warn" /> {w}
              </li>
            ))}
          </ul>
        )}

        {style && <RememberStyle dna={style} sourceName={intake?.reference?.name ?? "คลิปตัวอย่าง"} alreadySaved={!!intake?.savedStyleId} />}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void revise(fix);
          }}
          className="mt-8 border-t border-line-2 pt-6"
        >
          <label htmlFor="studio-fix" className="text-[15px] font-semibold">
            อยากแก้ตรงไหน บอก Edity ได้เลย
          </label>
          <div className="mt-2.5 flex items-end gap-2 rounded-[16px] border border-line bg-white p-2 pl-4 focus-within:border-sky-deep">
            <textarea
              id="studio-fix"
              value={fix}
              onChange={(e) => setFix(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void revise(fix);
                }
              }}
              disabled={busy}
              rows={2}
              placeholder="เช่น คำว่า น้ำหอมคุณภาพ ให้เล็กลงแล้วขยับมากลางจอ"
              className="min-h-[48px] flex-1 resize-none bg-transparent py-1.5 text-[15px] outline-none placeholder:text-muted"
            />
            <button type="submit" disabled={busy || !fix.trim()} aria-label="ส่งให้ Edity แก้" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30">
              <Send size={17} />
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {FIXES.map((f) => (
              <button key={f} type="button" disabled={busy} onClick={() => void revise(f)} className="rounded-full border border-line bg-white px-3 py-1 text-[13px] text-ink-2 hover:border-n-400 hover:text-ink disabled:opacity-40">
                {f}
              </button>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}

function Options({
  mode,
  platform,
  setPlatform,
  length,
  setLength,
  vibe,
  setVibe,
}: {
  mode: DeskMode;
  platform: Platform;
  setPlatform: (p: Platform) => void;
  length: number;
  setLength: (n: number) => void;
  vibe: StylePreset | null;
  setVibe: (v: StylePreset | null) => void;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line-2 pt-5">
      <Segmented label="ลงที่" value={platform} onChange={setPlatform} options={[{ v: "tiktok", label: "TikTok / Reels" }, { v: "lemon8", label: "Lemon8" }]} />
      {mode === "brief" && <Segmented label="ความยาว" value={length} onChange={setLength} options={LENGTHS.map((l) => ({ v: l.v, label: l.label }))} />}
      {mode === "brief" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] text-ink-2">แนว</span>
          {VIBES.map((v) => (
            <button
              key={v.label}
              type="button"
              aria-pressed={vibe === v.id}
              onClick={() => setVibe(v.id)}
              className={cn("rounded-full border px-3 py-1 text-[13px] transition-colors", vibe === v.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2 hover:text-ink")}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Segmented<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { v: T; label: string }[] }) {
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
            onClick={() => onChange(o.v)}
            className={cn("rounded-full px-3 py-1 text-[13px] transition-colors", value === o.v ? "bg-n-100 font-semibold text-ink" : "text-ink-2 hover:text-ink")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function StepRow({ s }: { s: StepState }) {
  const kind = s.status === "done" ? "tick" : s.status === "running" ? "now" : s.status === "error" || s.status === "skipped" ? "strike" : "wait";
  return (
    <li className={cn("flex items-start gap-2.5 text-[15px]", s.status === "pending" && "text-muted", s.status === "skipped" && "text-muted line-through decoration-n-300")}>
      <Mark kind={kind} className={cn("mt-0.5", s.status === "done" && "text-good", s.status === "error" && "text-bad")} />
      <span className="min-w-0">
        <span className={cn(s.status === "running" && "font-semibold")}>{s.label}</span>
        {s.progress && s.status === "running" && (
          <span className="tnum ml-2 text-[13px] text-muted">
            {s.progress.done}/{s.progress.total}
          </span>
        )}
        {s.detail && s.status !== "pending" && <span className="block text-[13px] text-ink-2">{s.detail}</span>}
      </span>
    </li>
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
    <ul className="mt-4 grid max-w-[560px] grid-cols-2 gap-x-4 gap-y-1.5 text-[14px]">
      {facts.map((f) => (
        <li key={f} className="flex items-center gap-1.5">
          <Mark kind="tick" className="h-4 w-4 text-good" /> {f}
        </li>
      ))}
    </ul>
  );
}

/** keep the style that was just read, so next time no reference clip is needed */
function RememberStyle({ dna, sourceName, alreadySaved }: { dna: StyleDNA; sourceName: string; alreadySaved: boolean }) {
  const user = useSession((s) => s.user);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">(alreadySaved ? "saved" : "idle");
  const [asDefault, setAsDefault] = useState(true);
  const save = async () => {
    setState("saving");
    const m = await rememberStyle(dna, sourceName, asDefault);
    setState(m ? "saved" : "failed");
  };
  const notes = styleHighlights(dna);
  return (
    <section className="mt-8 border-t border-line-2 pt-6" aria-labelledby="style-h">
      <h2 id="style-h" className="text-[15px] font-semibold">
        สไตล์ที่ Edity อ่านจากคลิปของคุณ
      </h2>
      <p className="mt-1 max-w-[62ch] text-[14px] text-ink-2">{plain(dna.summary)}</p>
      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-5">
        {notes.map((t, i) => (
          <Note as="li" key={t} tone={i % 3 === 1 ? "lime" : i % 3 === 2 ? "white" : "sky"} tilt={[-1.2, 1, -0.6, 1.4, -1, 0.8][i % 6]} className="max-w-[200px] text-[14px]">
            {t}
          </Note>
        ))}
      </ul>
      <div className="mt-6">
        {state === "saved" ? (
          <p className="flex items-center gap-2 text-[14px]">
            <Mark kind="tick" className="text-good" /> Edity จำสไตล์นี้แล้ว ดูหรือแก้ได้ที่{" "}
            <Link href="/account" className="font-medium text-sky-deep hover:underline">
              สิ่งที่ AI จำเกี่ยวกับคุณ
            </Link>
          </p>
        ) : user ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button variant="sky" onClick={() => void save()} disabled={state === "saving"}>
              {state === "saving" ? "กำลังบันทึก…" : "จำสไตล์นี้ไว้ใช้ครั้งหน้า"}
            </Button>
            <label className="flex items-center gap-2 text-[14px] text-ink-2">
              <input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault(e.target.checked)} className="accent-[var(--ink)]" />
              ใช้เป็นสไตล์หลักเวลาไม่ได้ส่งคลิปตัวอย่าง
            </label>
            {state === "failed" && <p className="w-full text-sm text-bad">บันทึกไม่สำเร็จ ลองอีกครั้ง</p>}
          </div>
        ) : (
          <div className="max-w-[560px] rounded-[16px] border border-line bg-white p-5">
            <p className="mb-4 text-[15px] font-medium">เข้าสู่ระบบ แล้ว Edity จะจำสไตล์นี้ไว้ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ</p>
            <DemoSignIn compact submitLabel="เข้าสู่ระบบและจำสไตล์นี้" onDone={() => void save()} />
          </div>
        )}
      </div>
    </section>
  );
}

function probeDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (d: number) => {
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => done(0);
    v.src = url;
  });
}

/** keep internal names out of what the user reads */
function plain(t: string) {
  return t.replace(/\(?\s*(?:ตาม\s*)?StyleDNA[^)\s]*\)?/gi, "ตามสไตล์คลิปตัวอย่าง").replace(/CreatorMemory/gi, "งานเดิมของคุณ").replace(/\s{2,}/g, " ");
}

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}
