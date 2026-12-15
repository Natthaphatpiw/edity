"use client";

/**
 * /studio: desk → Edity reads the reference (notes stick as traits arrive) → optional
 * questions → edit + render → result with download, editor hand-off and fix requests.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, PencilLine, RotateCcw, Send, TriangleAlert, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { createProject } from "@/lib/editor/ops";
import { ASPECT_SIZES } from "@/lib/editor/types";
import { saveProject } from "@/lib/editor/persist";
import { clearChat, sendToAI, skipClarifyWithDefaults, stopAI, submitClarify, useAIChat } from "@/lib/ai/chat-store";
import { resetAIMemory, type AIRunResult, type StepId, type StepState, type StyleReference } from "@/lib/ai/pipeline-client";
import { DEFAULT_AI_TIER, STYLE_PRESETS, type StylePreset } from "@/lib/ai/contracts";
import { styleHighlights, type StyleDNA } from "@/lib/ai/reference";
import { ensureSignedIn, loadMemory, useSession } from "@/lib/api/session";
import { aiBlocked, api, needsPlan, needsSignIn, outOfCredits, signInHref } from "@/lib/api/client";
import { useCheckout } from "@/lib/billing/checkout-store";
import { Switch } from "@/components/workspace/form";
import { clearParked, saveParked, takeParked } from "@/lib/studio/park";
import { aiStatus } from "@/lib/api/ai";
import type { StyleProfile } from "@/lib/api/types";
import { handOver, handOverOverlays, openEditorWith, setAssetPrompt, useIntake, type Intake, type StagedPicture } from "@/lib/studio/intake";
import { creditLine } from "@/lib/ai/images";
import type { ImageCredit } from "@/lib/editor/types";
import { cn } from "@/lib/util/format";
import { ClarifyCards } from "@/components/ai/ClarifyCards";
import { Note } from "@/components/ui/Note";
import { Mark } from "@/components/ui/Marks";
import { Button, buttonClass } from "@/components/ui/Button";
import { SaveClip } from "@/components/clips/SaveClip";
import { Mascot } from "@/components/mascot/Mascot";
import { WaitBar, WaitingStory, WaitingTips, useEasedProgress } from "@/components/mascot/Waiting";
import { previewFootage, renderProject } from "@/lib/clips/render";
import { orderDesk, takeDesk, type DeskBrief } from "@/lib/studio/handoff";
import { countExport } from "@/lib/templates/open";
import { OutOfCredits } from "./OutOfCredits";
import { StyleDesk } from "./StyleDesk";
import { Facts as FileFacts } from "@/components/ui/Facts";

type Phase = "compose" | "signin" | "credits" | "working" | "rendering" | "done" | "revising" | "error";
const VIBE_NAMES: Partial<Record<StylePreset, string>> = {
  "kol-review": "ป้ายยา KOL ไวรัล",
  "beauty-glam": "บิวตี้ / น้ำหอมหรู",
  "teen-fast": "วัยรุ่นเร็วปัง",
  "tiktok-shop": "ขายของ TikTok Shop",
  "honest-review": "รีวิวจริงใจ",
  "lemon8-minimal": "Lemon8 มินิมอล",
};
const FIXES = ["ซับใหญ่ขึ้นอีกนิด", "เฮดไลน์เล็กลง ขยับมาตรงกลาง", "เพลงเบาลงหน่อย", "ขอสั้นลงเหลือ 30 วิ"];
const WEIGHTS: Partial<Record<StepId, number>> = { signals: 5, style: 18, refine: 8, analyze: 34, clarify: 10, plan: 14, review: 12, images: 8, apply: 4, revise: 60 };

export function Studio() {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const [savedRaw, setSaved] = useState<StyleProfile[]>([]);

  const [phase, setPhase] = useState<Phase>("compose");
  const [intake, setIntake] = useState<Intake | null>(null);
  const [refUrl, setRefUrl] = useState<string | null>(null);
  const [style, setStyle] = useState<StyleDNA | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [render, setRender] = useState({ p: 0, label: "" });
  const [video, setVideo] = useState<{ url: string; blob: Blob; ext: string; size: number; name: string } | null>(null);
  const openCheckout = useCheckout((s) => s.openCheckout);
  /** this cut is the free look at the first seconds, not the clip itself */
  const [previewing, setPreviewing] = useState(false);
  /** words brought from another page: a script from the planner, a client's brief */
  const [desk, setDesk] = useState<DeskBrief | null>(null);
  /** pictures sent from the standalone /images page */
  const [stagedPictures] = useState<StagedPicture[]>(() => useIntake.getState().stagedPictures);
  const [result, setResult] = useState<AIRunResult | null>(null);
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [fix, setFix] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const renderAbort = useRef<AbortController | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [hint, setHint] = useState<{ bonus: number; clip: number } | null>(null);
  const bonus = hint?.bonus ?? null;
  const typical = hint?.clip ?? null;
  useEffect(() => {
    let live = true;
    aiStatus()
      .then((st) => live && st.credits && setHint({ bonus: st.credits.signupBonus, clip: st.credits.typical.clip }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  /** keeps the chosen clips (in memory, and on disk for a Google sign-in that reloads the site), then goes to sign in */
  const goSignIn = async () => {
    if (intake && !video) {
      setLeaving(true);
      useIntake.getState().park(intake);
      await saveParked(intake);
    }
    router.push(signInHref("/studio"));
    // if they come back without signing in, the button works again
    setTimeout(() => setLeaving(false), 1500);
  };

  const msgs = useAIChat((s) => s.msgs);
  const pendingClarify = useAIChat((s) => s.pendingClarify);
  const lastAssistant = [...msgs].reverse().find((m) => m.role === "assistant");
  const steps: StepState[] = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.steps : [];
  // null until the account's memory has loaded; false = the creator paused it, so this cut starts from a blank slate
  const [memOn, setMemOn] = useState<boolean | null>(null);
  const saved = user && memOn !== false ? savedRaw : [];
  const switchMemory = (on: boolean) => {
    setMemOn(on);
    api("/v1/me/memory/enabled", { method: "PUT", body: { enabled: on } }).catch(() => setMemOn(!on));
  };
  const aspect = useEditor((s) => s.project.aspectRatio);

  // styles the signed-in user saved before
  useEffect(() => {
    if (!user) return;
    let live = true;
    loadMemory()
      .then((m) => {
        if (!live) return;
        setSaved(m.styles);
        setMemOn(m.enabled);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [user]);

  // files handed over from the home desk, /images page, or kept while the creator went to sign in
  useEffect(() => {
    if (useIntake.getState().stagedPictures.length) useIntake.getState().takeStagedPictures();
    const i = useIntake.getState().take();
    if (i?.manual) router.replace("/editor");
    else if (i) {
      // the copy on disk was only for a sign-in that reloads the site
      clearParked();
      void start(i);
    } else void takeParked().then((p) => p && start(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a script from the planner, or the brief of the job this clip is for (/studio?order=…)
  useEffect(() => {
    const given = takeDesk();
    const orderId = new URLSearchParams(window.location.search).get("order");
    let live = true;
    void (async () => {
      // the order can only be read once the session is known
      const d = given ?? (orderId && (await ensureSignedIn()) ? await orderDesk(orderId).catch(() => null) : null);
      if (live && d) setDesk(d);
    })();
    return () => {
      live = false;
    };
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

  /** what the AI reads: the note plus the options picked on the desk */
  const briefPrompt = (text: string, i: Intake | null = intake) => {
    const lines = [text || "ตัดต่อคลิปนี้ให้พร้อมโพสต์"];
    lines.push(i?.platform === "lemon8" ? "แพลตฟอร์ม: Lemon8 (อัตราส่วน 3:4)" : "แพลตฟอร์ม: TikTok / Reels (อัตราส่วน 9:16)");
    if (i?.vibe) lines.push(`สไตล์ที่เลือก: ${i.vibe} — ${STYLE_PRESETS[i.vibe]}`);
    if (i?.length) lines.push(`ความยาวเป้าหมาย: ประมาณ ${i.length} วินาที`);
    return lines.join("\n");
  };

  const renderVideo = async (preview = false) => {
    setPhase("rendering");
    setRender({ p: 0, label: "เตรียมเรนเดอร์" });
    const p = useEditor.getState().project;
    const ac = new AbortController();
    renderAbort.current = ac;
    const r = await renderProject(p, {
      fps: 30,
      onProgress: (pct) => setRender({ p: pct / 100, label: "" }),
      signal: ac.signal,
      ...(preview ? { maxSeconds: 15, scale: 2 / 3, quality: "medium", watermark: "ตัวอย่างจาก Edity" } : {}),
    });
    renderAbort.current = null;
    setVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return { url: URL.createObjectURL(r.blob), blob: r.blob, ext: r.ext, size: r.blob.size, name: `edity-${Date.now().toString(36)}.${r.ext}` };
    });
    setPreviewing(preview);
    // a preview is only for watching: it does not become the project in the editor
    if (preview) useEditor.getState().replaceProject(createProject("คลิปใหม่"));
    else {
      saveProject(p);
      countExport(p);
    }
    setPhase("done");
  };

  const fail = (e: unknown) => {
    const err = e as Error;
    if (err?.name === "AbortError") {
      setPhase(video ? "done" : "compose");
      return;
    }
    // signed out, or the session ended (the client already forgot the token): ask to sign in,
    // then carry on with the same files
    if (needsSignIn(e)) {
      setPhase("signin");
      window.scrollTo({ top: 0 });
      return;
    }
    // out of credits (or the account is paused): its own screen, with what still works
    if (outOfCredits(e) || aiBlocked(e)) {
      setError(null);
      setPhase("credits");
      window.scrollTo({ top: 0 });
      return;
    }
    setError(err?.message || String(e));
    setPhase("error");
  };

  /** one cut at a time: a second call while one is starting or running is dropped */
  const starting = useRef(false);
  async function start(i: Intake, preview = false) {
    if (starting.current) return;
    starting.current = true;
    try {
      await begin(i, preview);
    } finally {
      starting.current = false;
    }
  }

  async function begin(i: Intake, preview = false) {
    setIntake(i);
    setLeaving(false);
    // the AI needs an account: ask before the slow part, the chosen files stay in this page
    if ((await aiStatus()).configured && !(await ensureSignedIn())) {
      setPhase("signin");
      window.scrollTo({ top: 0 });
      return;
    }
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
        aspectRatio: i.platform === "lemon8" ? "3:4" : "9:16",
      });
      resetAIMemory();
      clearChat();
      const { importFiles } = await import("@/components/editor/actions");
      const footage = preview ? [await previewFootage(i.footage[0])] : i.footage;
      const errs = await importFiles(footage, { addToTimeline: true });
      if (!useEditor.getState().project.assets.some((a) => a.kind === "video")) throw new Error(errs[0] ?? "อ่านไฟล์วิดีโอไม่ได้");
      // the user's own pictures & secondary overlay videos go into the media bin only; the plan places them
      if (i.pictures?.length && !preview) {
        handOver(i.pictures);
        i.pictures.forEach((f, idx) => setAssetPrompt(f, i.picturePrompts?.[idx]));
        await importFiles(i.pictures, { addToTimeline: false, prompts: i.picturePrompts });
      }
      if (i.overlays?.length && !preview) {
        handOverOverlays(i.overlays);
        i.overlays.forEach((f, idx) => setAssetPrompt(f, i.overlayPrompts?.[idx]));
        await importFiles(i.overlays, { addToTimeline: false, prompts: i.overlayPrompts });
      }

      let reference: StyleReference | undefined;
      if (i.mode === "reference") {
        if (savedStyle) reference = { kind: "saved", dna: savedStyle.dna, name: savedStyle.name };
        else if (i.reference) reference = { kind: "file", file: i.reference, duration: await probeDuration(i.reference) };
      }
      const vibeLabel = i.vibe ? VIBE_NAMES[i.vibe] : "";
      const display = i.brief || (reference ? "ตัดตามคลิปต้นแบบของฉัน" : vibeLabel ? `ตัดแนว${vibeLabel}` : "ตัดต่อคลิปนี้ให้พร้อมโพสต์");
      // reference with no brief: no questions, straight to editing in that style (length still counts)
      const prompt = reference ? (i.brief ? briefPrompt(i.brief, i) : i.length ? `ความยาวเป้าหมาย: ประมาณ ${i.length} วินาที` : "") : briefPrompt(i.brief, i);
      const res = await sendToAI(display, { prompt, reference, tier: preview ? "balanced" : (i.tier ?? DEFAULT_AI_TIER), onStyle: setStyle, freePreview: preview, skipClarify: preview || undefined });
      if (!res) {
        setPhase("compose");
        return;
      }
      setResult(res);
      if (res.kind === "edit" && res.style) setStyle(res.style);
      await renderVideo(preview);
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
      const tier = intake?.tier ?? DEFAULT_AI_TIER;
      const res = await sendToAI(request, full ? { prompt: briefPrompt(intake?.brief || "ตัดต่อคลิปนี้ให้พร้อมโพสต์"), full: true, tier } : { tier });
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
    setPreviewing(false);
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
  // what the reader sees: eased, always inching forward, short of 100% until the video exists.
  // It holds still while a question is waiting for an answer.
  const shownProgress = useEasedProgress(overall, (phase === "working" || phase === "rendering" || phase === "revising") && !pendingClarify, startedAt);
  // the questions can run long; once they are answered, bring the reader back up to the story and the bar
  const wasAsked = useRef(false);
  useEffect(() => {
    if (wasAsked.current && !pendingClarify && !video) window.scrollTo({ top: 0 });
    wasAsked.current = !!pendingClarify;
  }, [pendingClarify, video]);

  /* ---------------- compose ---------------- */
  if (phase === "compose")
    return (
      <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
        <h1 className="text-2xl font-bold leading-tight tracking-[-0.01em] md:text-3xl">ตัดคลิปใหม่</h1>
        <p className="mt-2 max-w-[62ch] text-ink-2">
          ส่งคลิปต้นแบบให้ Edity ตัดตาม หรือให้ Edity คิดแนวและตัดให้เอง ผลลัพธ์เปิดแก้ต่อใน Editor ได้ทุกชิ้น อยากตัดเองก็เปิด Editor ได้เลย
        </p>
        {desk && (
          <div className="mt-5 flex max-w-[720px] items-start gap-3 rounded-xl bg-sky-tint px-4 py-3 text-sm">
            <p className="min-w-0 flex-1">
              <span className="font-semibold">{desk.from}</span> ใส่ไว้ในช่องคำสั่งแล้ว เลือกคลิปที่ถ่ายได้เลย
            </p>
            <button type="button" onClick={() => setDesk(null)} aria-label="ไม่ใช้" className="-my-1 grid size-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-white">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="mt-7">
          <StyleDesk
            key={desk ? desk.text : stagedPictures.length ? `staged-${stagedPictures.length}` : "blank"}
            initialMode={desk || stagedPictures.length ? "brief" : undefined}
            initialBrief={desk?.text}
            initialPictures={stagedPictures.length ? stagedPictures : undefined}
            compact
            onSubmit={(i) => void start(i)}
            onManual={(i) => openEditorWith(i, router)}
            saved={saved.map((x) => ({ id: x.id, name: x.name, notes: styleHighlights(x.dna) }))}
          />
        </div>
        {user && memOn !== null && (
          <div className="mt-8 max-w-[62ch] border-t border-line-2 pt-5">
            <Switch
              checked={memOn}
              onChange={switchMemory}
              label="ใช้ความจำของฉันกับคลิปนี้"
              sub={
                memOn ? (
                  <>
                    Edity ตัดตามสไตล์และกฎที่จำไว้ แล้วจดสิ่งที่คุณขอแก้ไว้ใช้ครั้งหน้า{" "}
                    <Link href="/account#memory" className="-my-2.5 inline-block py-2.5 font-medium text-sky-deep hover:underline">
                      ดูสิ่งที่จำไว้
                    </Link>
                  </>
                ) : (
                  "ปิดอยู่ Edity จะตัดเหมือนเพิ่งรู้จักคุณ ไม่อ่านและไม่จดอะไรเพิ่ม ของเดิมที่จำไว้ยังอยู่ เปิดกลับมาใช้ได้ทุกเมื่อ"
                )
              }
            />
          </div>
        )}
        {!user && (
          <p className="mt-8 max-w-[62ch] border-t border-line-2 pt-5 text-sm text-ink-2">
            <Link href={signInHref("/studio")} className="font-medium text-sky-deep hover:underline">
              เข้าสู่ระบบ
            </Link>{" "}
            แล้ว Edity จะจำสไตล์จากคลิปตัวอย่างและสิ่งที่คุณขอแก้ไว้ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ
          </p>
        )}
      </div>
    );

  /* ---------------- sign in first ---------------- */
  if (phase === "signin")
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16">
        <h1 className="text-2xl font-bold leading-snug">เข้าสู่ระบบก่อนให้ Edity ตัดคลิป</h1>
        <p className="mt-2 max-w-[48ch] text-ink-2">
          งานที่ AI ทำใช้เครดิตของบัญชี{bonus ? ` สมัครใหม่ได้ ${bonus} เครดิตฟรี` : " สมัครใหม่ได้เครดิตฟรี"}
          {intake?.footage.length ? ` คลิปที่เลือกไว้ ${intake.footage.length} ไฟล์ยังอยู่ครบ เข้าสู่ระบบแล้วเริ่มตัดต่อทันที` : ""}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button onClick={() => void goSignIn()} disabled={leaving}>
            {leaving ? "กำลังเก็บคลิปไว้ให้…" : "เข้าสู่ระบบหรือสมัครฟรี"}
          </Button>
          {intake && !video && (
            <Button variant="line" onClick={() => openEditorWith(intake, router)}>
              ตัดต่อเองใน Editor
            </Button>
          )}
        </div>
        <p className="mt-4 max-w-[48ch] text-sm text-ink-2">ตัดต่อเองและใช้เทมเพลตได้โดยไม่ต้องมีบัญชี</p>
        <button type="button" onClick={() => (video ? setPhase("done") : reset())} className="mt-6 text-sm text-ink-2 underline-offset-4 hover:underline">
          {video ? "กลับไปที่คลิป" : "กลับไปเลือกไฟล์"}
        </button>
      </div>
    );

  /* ---------------- out of credits ---------------- */
  if (phase === "credits")
    return (
      <OutOfCredits
        user={user}
        message={error}
        typical={typical}
        canPreview={!!intake && !video}
        onPaid={() => (intake && !video ? void start(intake) : setPhase(video ? "done" : "compose"))}
        onPreview={() => intake && void start(intake, true)}
        onManual={intake && !video ? () => openEditorWith(intake, router) : undefined}
        onBack={() => (video ? setPhase("done") : reset())}
        backLabel={video ? "กลับไปที่คลิป" : "กลับไปเลือกไฟล์"}
      />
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

  /* ---------------- working / rendering (before the first video) ---------------- */
  // a black box on purpose: one heading, a story to watch, one bar. What the work consists of is not shown.
  if (!video)
    return (
      <div className={cn("mx-auto px-4 pb-8 pt-6 sm:px-6 md:pt-10", pendingClarify ? "max-w-[1240px]" : "max-w-[720px]")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight tracking-[-0.01em] md:text-3xl">{pendingClarify ? "ขอถามก่อนตัด" : "Edity กำลังตัดคลิปให้คุณ"}</h1>
            {!pendingClarify && <p className="mt-1.5 text-sm text-ink-2">ใช้เวลาราว 1 ถึง 3 นาที เปิดหน้านี้ค้างไว้ก่อนนะ</p>}
          </div>
          <button type="button" onClick={cancel} className="min-h-10 shrink-0 rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-n-100 hover:text-ink">
            ยกเลิก
          </button>
        </div>

        {pendingClarify ? (
          <div className="-mx-4 mt-2">
            <ClarifyCards request={pendingClarify} theme="light" onSubmit={submitClarify} onSkip={skipClarifyWithDefaults} />
          </div>
        ) : (
          <>
            <WaitingStory run={startedAt} className="mt-3 md:mt-5" />
            <WaitBar value={shownProgress} elapsed={clock(elapsed)} className="mt-1" />
            <WaitingTips run={startedAt} className="mt-6 border-t border-line-2 pt-5" />
          </>
        )}
      </div>
    );

  /* ---------------- result ---------------- */
  const busy = phase !== "done";
  return (
    <div className="mx-auto grid max-w-[1120px] grid-cols-[minmax(0,1fr)] gap-8 px-4 pb-10 pt-8 sm:px-6 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:gap-12 md:pt-10">
      <div className="relative mx-auto w-full max-w-[360px]">
        <div className="overflow-hidden rounded-3xl bg-n-900 shadow-object ring-1 ring-ink/80" style={{ aspectRatio: `${ASPECT_SIZES[aspect].w}/${ASPECT_SIZES[aspect].h}` }}>
          <video key={video.url} src={video.url} controls playsInline autoPlay muted loop className="h-full w-full object-contain" />
        </div>
        {busy && (
          <div className="absolute inset-0 grid place-items-center rounded-3xl bg-ink/75 p-6 text-center text-white">
            <div className="w-full max-w-[220px]">
              <Mascot size={84} action="think" className="mx-auto" />
              <p className="mt-3 font-semibold">กำลังแก้คลิปตามที่ขอ</p>
              <WaitBar value={shownProgress} elapsed={clock(elapsed)} tone="dark" className="mt-3 text-left" />
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold leading-tight tracking-[-0.01em] md:text-3xl">{previewing ? "ตัวอย่าง 15 วินาทีแรก" : "คลิปพร้อมโพสต์แล้ว"}</h1>
          <button type="button" onClick={reset} className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-n-100 hover:text-ink">
            <RotateCcw size={14} /> คลิปใหม่
          </button>
        </div>
        <p className="mt-3 max-w-[62ch] text-base leading-relaxed text-ink-2">{plain(lastReply ?? (result?.kind === "edit" ? result.script.summary : ""))}</p>

        {previewing && (
          <div className="mt-6 max-w-[520px] rounded-2xl border border-line px-4 py-4">
            <p className="text-base font-semibold">ชอบแนวนี้ไหม ตัดทั้งคลิปต่อได้เลย</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">คลิปเต็มไม่มีลายน้ำ แก้ต่อได้ทุกชิ้น {typical ? `ใช้ราว ${typical} เครดิต ` : ""}คลิปที่เลือกไว้ยังอยู่ครบ</p>
            <Button
              className="mt-4"
              onClick={() =>
                (user?.credits ?? 0) > 0
                  ? intake && void start(intake)
                  : openCheckout({ kind: "credits", sub: "จ่ายแล้ว Edity ตัดทั้งคลิปให้ทันที", onSuccess: () => intake && void start(intake) })
              }
            >
              ตัดทั้งคลิป
            </Button>
          </div>
        )}

        {!previewing && result?.kind === "edit" && <Facts r={result} />}

        {!previewing && (
          <div className="mt-6 flex flex-wrap items-start gap-2.5">
            <a href={video.url} download={video.name} aria-disabled={busy} className={cn(buttonClass("ink", "md"), busy && "pointer-events-none opacity-40")}>
              <Download size={17} /> ดาวน์โหลดวิดีโอ
            </a>
            <SaveClip
              key={video.url}
              blob={video.blob}
              name={video.name}
              title={useEditor.getState().project.name || intake?.brief.slice(0, 60) || "คลิปจาก Edity"}
              project={() => useEditor.getState().project}
              orderId={desk?.orderId}
              disabled={busy}
            />
            <Button variant="quiet" disabled={busy} onClick={() => router.push("/editor")}>
              <PencilLine size={17} /> แก้ละเอียดใน Editor
            </Button>
          </div>
        )}
        <FileFacts className="tnum mt-2 text-xs text-ink-2">
          {`${(video.size / 1024 / 1024).toFixed(1)} MB`}
          {video.ext.toUpperCase()}
          {`${ASPECT_SIZES[aspect].w}×${ASPECT_SIZES[aspect].h}`}
        </FileFacts>

        {!previewing && result?.kind === "edit" && result.fallbacks.length > 0 && (
          <div className="mt-5 rounded-xl bg-sky-tint px-4 py-3 text-sm text-sky-ink">
            <p className="font-semibold">
              {result.fallbackReasons.some((x) => /หนาแน่น|high demand|503|429/i.test(x)) ? "ตอนนี้คนใช้เยอะ Edity เลยตัดแบบด่วนให้ก่อน" : "บางขั้นตอนไม่สำเร็จ Edity เลยตัดแบบด่วนให้ก่อน"}
            </p>
            <button type="button" disabled={busy} onClick={() => void revise(intake?.brief || "ตัดต่อคลิปนี้ให้พร้อมโพสต์", true)} className="mt-1 font-medium underline disabled:opacity-40">
              ตัดใหม่อีกรอบให้ละเอียดขึ้น
            </button>
          </div>
        )}
        {!previewing && result?.kind === "edit" && result.warnings.length > 0 && (
          <ul className="mt-4 space-y-1 text-sm text-ink-2">
            {result.warnings.slice(0, 4).map((w, i) => (
              <li key={i} className="flex gap-2">
                <TriangleAlert size={15} className="mt-1 shrink-0 text-warn" /> {w}
              </li>
            ))}
          </ul>
        )}

        {!previewing && result?.kind === "edit" && result.credits.length > 0 && <Credits credits={result.credits} />}

        {style && <RememberStyle dna={style} sourceName={intake?.reference?.name ?? "คลิปตัวอย่าง"} alreadySaved={!!intake?.savedStyleId} />}

        {!previewing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void revise(fix);
          }}
          className="mt-8 border-t border-line-2 pt-6"
        >
          <label htmlFor="studio-fix" className="text-base font-semibold">
            อยากแก้ตรงไหน บอก Edity ได้เลย
          </label>
          <div className="mt-2.5 flex items-end gap-2 rounded-2xl border border-line bg-white p-2 pl-4 focus-within:border-sky-deep">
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
              className="min-h-[48px] flex-1 resize-none bg-transparent py-1.5 text-base outline-none placeholder:text-muted"
            />
            <button type="submit" disabled={busy || !fix.trim()} aria-label="ส่งให้ Edity แก้" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30">
              <Send size={17} />
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {FIXES.map((f) => (
              <button key={f} type="button" disabled={busy} onClick={() => void revise(f)} className="rounded-full border border-line bg-white px-3 py-1 text-sm text-ink-2 hover:border-n-400 hover:text-ink disabled:opacity-40">
                {f}
              </button>
            ))}
          </div>
        </form>
        )}
      </div>
    </div>
  );
}


/** where the illustrations came from: free pictures need their credit under the post */
function Credits({ credits }: { credits: ImageCredit[] }) {
  const [copied, setCopied] = useState(false);
  const free = credits.filter((c) => c.source === "openverse" || c.source === "wikimedia");
  const text = credits.map(creditLine).join("\n");
  return (
    <details className="mt-5 rounded-xl border border-line px-4 py-3 text-sm">
      <summary className="inline-flex min-h-10 cursor-pointer items-center font-semibold">
        ที่มาของภาพประกอบ {credits.length} ภาพ
        {free.length > 0 && <span className="font-normal text-ink-2"> ภาพจากคลังฟรีต้องใส่เครดิตใต้โพสต์</span>}
      </summary>
      <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
        {credits.map((c, i) => (
          <li key={i}>
            {c.pageUrl ? (
              <a href={c.pageUrl} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline">
                {creditLine(c)}
              </a>
            ) : (
              creditLine(c)
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="line"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            });
          }}
        >
          {copied ? "คัดลอกแล้ว" : "คัดลอกเครดิต"}
        </Button>
        {credits.some((c) => c.source === "openverse") && (
          <span className="text-xs text-muted">ค้นภาพผ่าน Openverse ซึ่งไม่ได้รับรองหรือเกี่ยวข้องกับ Edity</span>
        )}
      </div>
    </details>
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
    (r.stats.images ?? 0) > 0 && `ภาพประกอบ ${r.stats.images}`,
    (r.stats.overlays ?? 0) > 0 && `คลิปรอง/ซ้อนภาพ ${r.stats.overlays}`,
  ].filter(Boolean) as string[];
  return (
    <ul className="mt-4 grid max-w-[560px] grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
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
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed" | "plan">(alreadySaved ? "saved" : "idle");
  const [asDefault, setAsDefault] = useState(true);
  const save = async () => {
    setState("saving");
    try {
      await api("/v1/me/memory/styles", { method: "POST", body: { dna, sourceName, makeDefault: asDefault } });
      setState("saved");
    } catch (e) {
      setState(needsPlan(e) ? "plan" : "failed");
    }
  };
  const notes = styleHighlights(dna);
  return (
    <section className="mt-8 border-t border-line-2 pt-6" aria-labelledby="style-h">
      <h2 id="style-h" className="text-base font-semibold">
        สไตล์ที่ Edity อ่านจากคลิปของคุณ
      </h2>
      <p className="mt-1 max-w-[62ch] text-sm text-ink-2">{plain(dna.summary)}</p>
      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-5">
        {notes.map((t, i) => (
          <Note as="li" key={t} tone={i % 3 === 1 ? "lime" : i % 3 === 2 ? "white" : "sky"} tilt={[-1.2, 1, -0.6, 1.4, -1, 0.8][i % 6]} className="max-w-[200px] text-sm">
            {t}
          </Note>
        ))}
      </ul>
      <div className="mt-6">
        {state === "saved" ? (
          <p className="flex items-center gap-2 text-sm">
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
            <label className="flex items-center gap-2 text-sm text-ink-2">
              <input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault(e.target.checked)} className="accent-[var(--ink)]" />
              ใช้เป็นสไตล์หลักเวลาไม่ได้ส่งคลิปตัวอย่าง
            </label>
            {state === "failed" && <p className="w-full text-sm text-bad">บันทึกไม่สำเร็จ ลองอีกครั้ง</p>}
            {state === "plan" && (
              <p className="w-full max-w-[56ch] text-sm text-ink-2">
                แผนฟรีจำได้ 1 สไตล์ และใช้ไปแล้ว{" "}
                <button type="button" onClick={() => openCheckout({ kind: "pro_plan", heading: "Edity Pro", sub: "เก็บสไตล์แยกตามแบรนด์ได้หลายแบบ", onSuccess: () => void save() })} className="font-semibold text-ink underline underline-offset-4">
                  ดูแพ็กเกจ Pro
                </button>{" "}
                หรือ{" "}
                <Link href="/account#memory" className="font-semibold text-ink underline underline-offset-4">
                  ลบสไตล์เดิม
                </Link>
              </p>
            )}
          </div>
        ) : (
          <p className="max-w-[56ch] text-base">
            <a href={signInHref("/account")} target="_blank" rel="noreferrer" className="font-semibold text-sky-deep underline-offset-4 hover:underline">
              เข้าสู่ระบบในแท็บใหม่
            </a>{" "}
            แล้วกลับมาที่หน้านี้ จะกดให้ Edity จำสไตล์นี้ไว้ได้ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ
          </p>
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
