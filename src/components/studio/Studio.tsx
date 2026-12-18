"use client";

/**
 * /studio: desk → Edity reads the reference (notes stick as traits arrive) → optional
 * questions → edit + render → result with download, editor hand-off and fix requests.
 *
 * A cut that was under way when the page was closed goes on when the page opens again (held-runs.ts).
 * It is let go of once its video exists, so closing the page while the video is being made loses nothing.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { createProject } from "@/lib/editor/ops";
import { ASPECT_SIZES } from "@/lib/editor/types";
import { draftMark, saveProject } from "@/lib/editor/persist";
import { clearChat, goOn, lastRun, sendToAI, skipClarifyWithDefaults, startOver, stopAI, submitClarify, useAIChat } from "@/lib/ai/chat-store";
import { filesOf, forget, inThai, intakeOf, projectOf, useHeldRuns, type Desk, type RunView } from "@/lib/ai/held-runs";
import { resetAIMemory, type AIRunResult, type StepId, type StepState, type StyleReference } from "@/lib/ai/pipeline-client";
import { DEFAULT_AI_TIER, STYLE_PRESETS, type StylePreset } from "@/lib/ai/contracts";
import { styleHighlights, type StyleDNA } from "@/lib/ai/reference";
import { ensureSignedIn, loadMemory, useSession } from "@/lib/api/session";
import { aiBlocked, api, getToken, needsPlan, needsSignIn, outOfCredits, signInHref } from "@/lib/api/client";
import { useCheckout } from "@/lib/billing/checkout-store";
import { areaClass, Switch } from "@/components/workspace/form";
import { clearParked, saveParked, takeParked } from "@/lib/studio/park";
import { aiStatus } from "@/lib/api/ai";
import type { StyleProfile } from "@/lib/api/types";
import { handOver, handOverOverlays, openEditorWith, setAssetPrompt, useIntake, type Intake, type StagedPicture } from "@/lib/studio/intake";
import { creditLine } from "@/lib/ai/images";
import type { ImageCredit } from "@/lib/editor/types";
import { cn } from "@/lib/util/format";
import { ClarifyCards } from "@/components/ai/ClarifyCards";
import { HELD_WORDS, HeldRuns } from "@/components/ai/HeldRuns";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card, CardHead, IconTile } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Mark } from "@/components/ui/Marks";
import { Note } from "@/components/ui/Note";
import { Page } from "@/components/ui/PageHead";
import { chipClass } from "@/components/ui/Pick";
import { SkyTop } from "@/components/ui/SkyTop";
import { SaveClip } from "@/components/clips/SaveClip";
import { Mascot } from "@/components/mascot/Mascot";
import { WaitBar, WaitingStory, WaitingTips, useEasedProgress } from "@/components/mascot/Waiting";
import { previewFootage, renderProject } from "@/lib/clips/render";
import { orderDesk, takeDesk, type DeskBrief } from "@/lib/studio/handoff";
import { countExport } from "@/lib/templates/open";
import { openHeld } from "@/lib/clips/library";
import { OutOfCredits } from "./OutOfCredits";
import { Stage } from "./Stage";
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
  /** clips and way of working picked on the home page */
  const [fromHome] = useState(() => useIntake.getState().desk);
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
    // a cut that had already begun is kept by itself and goes on after signing in
    const begun = useHeldRuns.getState().views.some((v) => v.run.id === lastRun());
    if (intake && !video && !begun) {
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
  /** the page may be closed: this cut goes on later */
  const kept = useAIChat((s) => s.held);
  const [resumed, setResumed] = useState(false);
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
    useIntake.setState({ desk: null });
    const i = useIntake.getState().take();
    if (i?.manual) router.replace("/editor");
    else if (i) {
      // the copy on disk was only for a sign-in that reloads the site
      clearParked();
      void start(i);
    } else
      void takeParked().then(async (p) => {
        if (p) return start(p);
        // a cut that was under way when the page was closed. Someone who came with a new clip or a brief starts that instead
        if (!getToken() || !(await ensureSignedIn())) return;
        const asked = new URLSearchParams(window.location.search);
        const views = await useHeldRuns.getState().refresh();
        const wanted = asked.get("run");
        if (wanted) window.history.replaceState(null, "", "/studio");
        // this page is kept while other pages are open: leave what it shows alone
        if (starting.current || useAIChat.getState().busy || (!wanted && phase !== "compose" && phase !== "signin")) return;
        const cameForNew = fromHome?.footage.length || stagedPictures.length || asked.get("order");
        const next = wanted
          ? views.find((v) => v.run.id === wanted)
          : cameForNew
            ? undefined
            : // the finished clip becomes the draft. If the draft was worked on since, the creator decides (the card on the desk)
              views.find((v) => v.run.where === "studio" && (v.state === "going" || v.state === "ready") && v.run.draft === draftMark());
        if (next) void carryOn(next);
      });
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
    // nothing is lost when the cut is kept, so there is nothing to warn about
    const onLeave = (e: BeforeUnloadEvent) => {
      if (phase !== "rendering" && !useAIChat.getState().held) e.preventDefault();
    };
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
      if (!(await saveProject(p))) setError("ส่งออกวิดีโอแล้ว แต่เก็บร่างในเครื่องไม่ได้ โปรดเพิ่มพื้นที่ว่างก่อนปิดหน้านี้");
      countExport(p);
    }
    const id = lastRun();
    if (id) void forget(id);
    setPhase("done");
  };

  const fail = (e: unknown) => {
    const err = e as Error;
    if (err?.name === "AbortError") {
      const id = lastRun();
      if (id) void forget(id);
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
    setError(inThai(e, "ตัดคลิปไม่สำเร็จ"));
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

  /** goes on with a cut that was cut short, or that failed: what was paid for is not paid for again */
  async function carryOn(view: RunView) {
    if (starting.current) return;
    starting.current = true;
    const { run } = view;
    try {
      const files = await filesOf(run);
      setIntake(await intakeOf(run, files));
      setError(null);
      setResult(null);
      setLastReply(null);
      setStyle(run.reference?.kind === "saved" ? run.reference.dna : null);
      setVideo(null);
      setRefUrl(files.reference ? URL.createObjectURL(files.reference) : null);
      setResumed(view.state !== "expired");
      setStartedAt(Date.now());
      setNow(Date.now());
      setPhase("working");
      window.scrollTo({ top: 0 });
      const project = await projectOf(run);
      if (!project) throw new Error(HELD_WORDS.lost.line);
      const ed = useEditor.getState();
      ed.setPlaying(false);
      ed.replaceProject(project);
      clearChat();
      const res = await (view.state === "expired" ? startOver : goOn)(view, { onStyle: setStyle });
      if (!res) return setPhase("compose");
      if (res.kind === "edit") {
        setResult(res);
        if (res.style) setStyle(res.style);
      } else setLastReply(res.reply);
      await renderVideo(run.freePreview);
    } catch (e) {
      fail(e);
    } finally {
      starting.current = false;
    }
  }
  /** asks again how the cut that just stopped stands */
  const stopped = async () => (await useHeldRuns.getState().refresh()).find((v) => v.run.id === lastRun());
  /** tries a cut again: from where it stopped when that is kept, else from the start */
  const again = async (otherwise: () => void) => {
    const view = await stopped();
    if (view && view.state !== "lost") void carryOn(view);
    else otherwise();
  };

  async function begin(i: Intake, preview = false) {
    setResumed(false);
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
      const res = await sendToAI(display, { prompt, reference, tier: preview ? "balanced" : (i.tier ?? DEFAULT_AI_TIER), onStyle: setStyle, freePreview: preview, skipClarify: preview || undefined, studio: { desk: deskOf(i), footage: preview ? i.footage : undefined } });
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
    setResumed(false);
    setFix("");
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase("revising");
    // a change is followed on the clip, where its progress is: on a phone that is far above the box it was asked in
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    try {
      const tier = intake?.tier ?? DEFAULT_AI_TIER;
      const studio = intake ? { desk: deskOf(intake) } : undefined;
      const res = await sendToAI(request, full ? { prompt: briefPrompt(intake?.brief || "ตัดต่อคลิปนี้ให้พร้อมโพสต์"), full: true, tier, studio } : { tier, studio });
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
      <>
        <SkyTop tall />
        <Page>
          <HeldRuns className="mb-4 md:mb-5" onGo={(v) => (v.run.where === "studio" ? void carryOn(v) : void openHeld(v, router).catch(() => undefined))} />
          <StyleDesk
            key={desk ? desk.text : stagedPictures.length ? `staged-${stagedPictures.length}` : "blank"}
            initialMode={desk || stagedPictures.length ? "brief" : fromHome?.mode}
            initialFootage={fromHome?.footage}
            initialBrief={desk?.text}
            initialPictures={stagedPictures.length ? stagedPictures : undefined}
            onSubmit={(i) => void start(i)}
            onManual={(i) => openEditorWith(i, router)}
            saved={saved.map((x) => ({ id: x.id, name: x.name, notes: styleHighlights(x.dna) }))}
            notice={
              desk && (
                <Note className="flex items-center gap-3 !py-2 pr-2">
                  <p className="min-w-0 flex-1 py-1 text-sm">
                    <span className="font-medium">{desk.from}</span> ใส่ไว้ในช่องคำสั่งแล้ว เลือกคลิปที่ถ่ายได้เลย
                  </p>
                  <button type="button" onClick={() => setDesk(null)} aria-label="ไม่ใช้" className="grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-white">
                    <X size={16} />
                  </button>
                </Note>
              )
            }
            memory={
              user && memOn !== null ? (
                <Switch
                  lead={<IconTile name="pen" />}
                  checked={memOn}
                  onChange={switchMemory}
                  label="ใช้ความจำของฉันกับคลิปนี้"
                  sub={
                    memOn ? (
                      <>
                        Edity ตัดตามสไตล์และกฎที่จำไว้ แล้วจดสิ่งที่คุณขอแก้ไว้ใช้ครั้งหน้า{" "}
                        <Link href="/account#memory" className="-my-3 inline-block py-3 font-medium text-sky-deep hover:text-ink hover:underline">
                          ดูสิ่งที่จำไว้
                        </Link>
                      </>
                    ) : (
                      "ปิดอยู่ Edity จะตัดเหมือนเพิ่งรู้จักคุณ ไม่อ่านและไม่จดอะไรเพิ่ม ของเดิมที่จำไว้ยังอยู่ เปิดกลับมาใช้ได้ทุกเมื่อ"
                    )
                  }
                />
              ) : !user ? (
                <p className="flex items-center gap-3.5 text-sm text-ink-2">
                  <IconTile name="pen" />
                  <span>
                    <Link href={signInHref("/studio")} className="-my-3 inline-block py-3 font-medium text-sky-deep hover:text-ink hover:underline">
                      เข้าสู่ระบบ
                    </Link>{" "}
                    แล้ว Edity จะจำสไตล์จากคลิปตัวอย่างและสิ่งที่คุณขอแก้ไว้ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ
                  </span>
                </p>
              ) : null
            }
          />
        </Page>
      </>
    );

  /* ---------------- sign in first ---------------- */
  if (phase === "signin")
    return (
      <Stage
        star
        title="เข้าสู่ระบบก่อนให้ Edity ตัดคลิป"
        sub={
          <>
            งานที่ AI ทำใช้เครดิตของบัญชี{bonus ? ` สมัครใหม่ได้ ${bonus} เครดิตฟรี` : " สมัครใหม่ได้เครดิตฟรี"}
            {intake?.footage.length ? ` คลิปที่เลือกไว้ ${intake.footage.length} ไฟล์ยังอยู่ครบ เข้าสู่ระบบแล้วเริ่มตัดต่อทันที` : ""}
          </>
        }
      >
        <div className="mt-6 flex flex-wrap justify-center gap-2.5 max-sm:[&>*]:w-full">
          <Button size="lg" onClick={() => void goSignIn()} disabled={leaving}>
            {leaving ? "กำลังเก็บคลิปไว้ให้…" : "เข้าสู่ระบบหรือสมัครฟรี"}
          </Button>
          {intake && !video && (
            <Button size="lg" variant="line" onClick={() => openEditorWith(intake, router)}>
              ตัดต่อเองใน Editor
            </Button>
          )}
        </div>
        <p className="mt-4 text-sm text-ink-2">ตัดต่อเองและใช้เทมเพลตได้โดยไม่ต้องมีบัญชี</p>
        <Button variant="quiet" size="sm" className="mt-3" onClick={() => (video ? setPhase("done") : reset())}>
          {video ? "กลับไปที่คลิป" : "กลับไปเลือกไฟล์"}
        </Button>
      </Stage>
    );

  /* ---------------- out of credits ---------------- */
  if (phase === "credits")
    return (
      <OutOfCredits
        user={user}
        message={error}
        typical={typical}
        canPreview={!!intake && !video}
        onPaid={() => void again(() => (intake && !video ? void start(intake) : setPhase(video ? "done" : "compose")))}
        onPreview={() => intake && void start(intake, true)}
        onManual={intake && !video ? () => openEditorWith(intake, router) : undefined}
        onBack={() => (video ? setPhase("done") : reset())}
        backLabel={video ? "กลับไปที่คลิป" : "กลับไปเลือกไฟล์"}
      />
    );

  /* ---------------- error ---------------- */
  if (phase === "error")
    return (
      <Stage star title={<StopTitle />}>
        <p role="alert" className="mx-auto mt-3 w-fit max-w-full break-words rounded-2xl bg-bad-tint px-4 py-3 text-sm text-bad">
          {error}
        </p>
        <HeldNote />
        <div className="mt-6 flex flex-wrap justify-center gap-2.5 max-sm:[&>*]:w-full">
          <Button size="lg" onClick={() => void again(() => void (video ? revise("ลองอีกครั้ง") : intake ? start(intake) : reset()))}>
            ลองอีกครั้ง
          </Button>
          <Button size="lg" variant="line" onClick={reset}>
            กลับไปเลือกไฟล์
          </Button>
        </div>
        <Button variant="quiet" size="sm" className="mt-3" onClick={() => router.push("/editor")}>
          เปิดใน Editor
        </Button>
      </Stage>
    );

  /* ---------------- working / rendering (before the first video) ---------------- */
  if (!video && pendingClarify)
    return (
      <>
        <SkyTop tall />
        <Page>
          <ClarifyCards
            request={pendingClarify}
            page
            action={
              <Button variant="quiet" onClick={cancel}>
                ยกเลิก
              </Button>
            }
            onSubmit={submitClarify}
            onSkip={skipClarifyWithDefaults}
          />
        </Page>
      </>
    );
  // a black box on purpose: one heading, a story to watch, one bar. What the work consists of is not shown.
  if (!video)
    return (
      <Stage
        title={resumed ? "Edity กำลังทำคลิปของคุณต่อ" : "Edity กำลังตัดคลิปให้คุณ"}
        sub={
          resumed
            ? "ทำต่อจากที่ค้างไว้ ขั้นที่เสร็จแล้วไม่คิดเครดิตซ้ำ"
            : kept || phase === "rendering"
              ? "ใช้เวลาราว 1 ถึง 3 นาที ถ้าต้องปิดหน้านี้ไปก่อน กลับมาแล้ว Edity ทำต่อให้"
              : "ใช้เวลาราว 1 ถึง 3 นาที เปิดหน้านี้ค้างไว้ก่อนนะ"
        }
        className="!max-w-[640px]"
      >
        <WaitingStory run={startedAt} className="mt-2 short:mx-auto short:max-w-[300px]" />
        <WaitBar value={shownProgress} elapsed={clock(elapsed)} className="mt-1 text-left" />
        <WaitingTips run={startedAt} className="mt-6 rounded-2xl bg-n-100 py-3.5 pl-4 pr-3 text-left" />
        <Button variant="quiet" size="sm" className="mt-4" onClick={cancel}>
          ยกเลิก
        </Button>
      </Stage>
    );

  /* ---------------- result ---------------- */
  const busy = phase !== "done";
  const { w, h } = ASPECT_SIZES[aspect];
  const edit = !previewing && result?.kind === "edit" ? result : null;
  const summary = plain(lastReply ?? (result?.kind === "edit" ? result.script.summary : ""));
  return (
    <>
      <SkyTop tall />
      <div className="wrap pb-10 pt-6 md:pt-10 short:pt-5">
        <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
          <section className="card grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,344px)_minmax(0,1fr)] md:gap-9" aria-labelledby="clip-ready">
            <div className="relative self-start rounded-2xl bg-sky-tint p-4 sm:p-5">
              {/* as large as fits the screen, in the clip's own shape */}
              <div className="mx-auto overflow-hidden rounded-xl bg-n-900 shadow-object" style={{ aspectRatio: `${w}/${h}`, width: `min(100%, max(13rem, calc((100dvh - 11rem) * ${w / h})))` }}>
                <video key={video.url} src={video.url} controls playsInline autoPlay muted loop className="h-full w-full object-contain" />
              </div>
              {busy && (
                <div className="absolute inset-0 grid place-items-center rounded-2xl bg-ink/80 p-6 text-center text-white">
                  <div className="w-full max-w-[220px]">
                    <Mascot size={96} action="think" className="mx-auto" />
                    <p className="mt-4 font-medium">กำลังแก้คลิปตามที่ขอ</p>
                    <WaitBar value={shownProgress} elapsed={clock(elapsed)} tone="dark" className="mt-3 text-left" />
                    <button type="button" onClick={cancel} className="mt-3 min-h-11 rounded-full px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-white">
                      ยกเลิก
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="min-w-0 md:py-2">
              <h1 id="clip-ready" className="text-3xl font-semibold md:text-4xl short:text-2xl">
                {previewing ? "ตัวอย่าง 15 วินาทีแรก" : "คลิปพร้อมโพสต์แล้ว"}
              </h1>
              {summary && <p className="mt-1.5 max-w-[60ch] text-ink-2">{summary}</p>}

              {previewing ? (
                <div className="mt-5 rounded-2xl bg-n-100 p-4 sm:p-5">
                  <p className="text-lg font-semibold">ชอบแนวนี้ไหม ตัดทั้งคลิปต่อได้เลย</p>
                  <p className="mt-1 text-sm text-ink-2">คลิปเต็มไม่มีลายน้ำ แก้ต่อได้ทุกชิ้น {typical ? `ใช้ราว ${typical} เครดิต ` : ""}คลิปที่เลือกไว้ยังอยู่ครบ</p>
                  <Button
                    size="lg"
                    className="mt-4 max-sm:w-full"
                    onClick={() =>
                      (user?.credits ?? 0) > 0
                        ? intake && void start(intake)
                        : openCheckout({ kind: "credits", sub: "จ่ายแล้ว Edity ตัดทั้งคลิปให้ทันที", onSuccess: () => intake && void start(intake) })
                    }
                  >
                    ตัดทั้งคลิป
                  </Button>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap items-start gap-2.5 max-sm:[&>*]:w-full">
                  <a href={video.url} download={video.name} aria-disabled={busy} className={buttonClass("ink", "lg")}>
                    <Duo name="download" size={20} invert={!busy} /> ดาวน์โหลดวิดีโอ
                  </a>
                  <Button size="lg" variant="line" disabled={busy} onClick={() => router.push("/editor")}>
                    แก้ละเอียดใน Editor
                  </Button>
                  <SaveClip
                    key={video.url}
                    size="lg"
                    className="max-sm:[&>button]:w-full"
                    blob={video.blob}
                    name={video.name}
                    title={useEditor.getState().project.name || intake?.brief.slice(0, 60) || "คลิปจาก Edity"}
                    project={() => useEditor.getState().project}
                    orderId={desk?.orderId}
                    disabled={busy}
                  />
                </div>
              )}
              <FileFacts className="tnum mt-3 text-sm text-ink-2">
                {`${(video.size / 1024 / 1024).toFixed(1)} MB`}
                {video.ext.toUpperCase()}
                {`${w}×${h}`}
              </FileFacts>

              {edit && edit.fallbacks.length > 0 && (
                <Note className="mt-4 text-sm">
                  <p className="font-medium">
                    {edit.fallbackReasons.some((x) => /หนาแน่น|high demand|503|429/i.test(x)) ? "ตอนนี้คนใช้เยอะ Edity เลยตัดแบบด่วนให้ก่อน" : "บางขั้นตอนไม่สำเร็จ Edity เลยตัดแบบด่วนให้ก่อน"}
                  </p>
                  <button type="button" disabled={busy} onClick={() => void revise(intake?.brief || "ตัดต่อคลิปนี้ให้พร้อมโพสต์", true)} className="-mb-2 inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline disabled:opacity-40">
                    ตัดใหม่อีกรอบให้ละเอียดขึ้น
                  </button>
                </Note>
              )}
              {edit && edit.warnings.length > 0 && (
                <ul className="mt-4 grid gap-1.5 rounded-2xl bg-warn-tint px-4 py-3 text-sm text-warn">
                  {edit.warnings.slice(0, 4).map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              )}

              {!previewing && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void revise(fix);
                  }}
                  className="mt-6 border-t border-line-2 pt-5"
                >
                  <label htmlFor="studio-fix" className="font-medium">
                    อยากแก้ตรงไหน บอก Edity ได้เลย
                  </label>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {FIXES.map((f) => (
                      <button key={f} type="button" disabled={busy} onClick={() => void revise(f)} className={chipClass(false)}>
                        {f}
                      </button>
                    ))}
                  </div>
                  <div className="relative mt-2.5">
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
                      className={cn(areaClass, "block resize-none !pr-16")}
                    />
                    <button
                      type="submit"
                      disabled={busy || !fix.trim()}
                      aria-label="ส่งให้ Edity แก้"
                      className="absolute bottom-2.5 right-2.5 grid size-11 place-items-center rounded-full bg-ink transition-colors hover:bg-n-800 disabled:bg-n-200"
                    >
                      <Duo name="send" size={20} invert={!busy && !!fix.trim()} />
                    </button>
                  </div>
                </form>
              )}
              <Button variant="quiet" size="sm" onClick={reset} className="-ml-4 mt-4 !text-sky-deep">
                ตัดคลิปใหม่
              </Button>
            </div>
          </section>

          {(style || edit) && (
            <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5", style && edit && "lg:grid-cols-[minmax(0,1fr)_356px]")}>
              {style && <RememberStyle dna={style} sourceName={intake?.reference?.name ?? "คลิปตัวอย่าง"} alreadySaved={!!intake?.savedStyleId} />}
              {edit && <Done r={edit} wide={!style} />}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** the desk as it was filled in, without the files: those are kept with the project */
const deskOf = (i: Intake): Desk => ({
  mode: i.mode,
  platform: i.platform,
  length: i.length,
  tier: i.tier,
  vibe: i.vibe,
  aiImages: i.aiImages,
  imageProvider: i.imageProvider,
  savedStyleId: i.savedStyleId,
  picturePrompts: i.picturePrompts,
  overlayPrompts: i.overlayPrompts,
  brief: i.brief,
});

/** what is kept of the cut that just stopped */
const useStopped = () => useHeldRuns((s) => s.views.find((v) => v.run.id === lastRun()));
/** a lost connection is a pause, not a failure */
function StopTitle() {
  return useStopped()?.state === "offline" ? "พักไว้กลางทาง" : "ตัดคลิปไม่สำเร็จ";
}
/** under an error: what trying again costs */
function HeldNote() {
  const view = useStopped();
  if (!view || view.state === "lost") return null;
  return <p className="mx-auto mt-3 max-w-[48ch] text-sm text-ink-2">{view.state === "failed" ? "ขั้นที่เสร็จแล้วเก็บไว้ให้ ลองอีกครั้งไม่คิดเครดิตซ้ำ" : HELD_WORDS[view.state].line}</p>;
}

/** where the illustrations came from: free pictures need their credit under the post */
function Credits({ credits }: { credits: ImageCredit[] }) {
  const [copied, setCopied] = useState(false);
  const free = credits.filter((c) => c.source === "openverse" || c.source === "wikimedia");
  const text = credits.map(creditLine).join("\n");
  return (
    <details className="mt-4 border-t border-line-2 pt-2 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">ที่มาของภาพประกอบ {credits.length} ภาพ</summary>
      {free.length > 0 && <p className="text-ink-2">ภาพจากคลังฟรีต้องใส่เครดิตใต้โพสต์</p>}
      <ul className="mt-2 grid gap-1 break-words text-ink-2">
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
      <Button
        size="sm"
        variant="line"
        className="mt-3"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          });
        }}
      >
        {copied ? "คัดลอกแล้ว" : "คัดลอกเครดิต"}
      </Button>
      {credits.some((c) => c.source === "openverse") && <p className="mt-2 text-xs text-ink-2">ค้นภาพผ่าน Openverse ซึ่งไม่ได้รับรองหรือเกี่ยวข้องกับ Edity</p>}
    </details>
  );
}

/** what went into this cut, counted from the project itself */
function Done({ r, wide }: { r: Extract<AIRunResult, { kind: "edit" }>; wide?: boolean }) {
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
    <Card aria-labelledby="done-h">
      <CardHead id="done-h" title="ในคลิปนี้" />
      <ul className={cn("mt-3 grid gap-x-6 gap-y-2 text-sm", wide ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:max-lg:grid-cols-2")}>
        {facts.map((f) => (
          <li key={f} className="flex items-center gap-2">
            <Mark kind="tick" className="h-4 w-4" /> {f}
          </li>
        ))}
      </ul>
      {r.credits.length > 0 && <Credits credits={r.credits} />}
    </Card>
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
    <Card aria-labelledby="style-h">
      <CardHead id="style-h" title="สไตล์ที่ Edity อ่านจากคลิปของคุณ" />
      <p className="mt-1 max-w-[66ch] text-sm text-ink-2">{plain(dna.summary)}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {notes.map((t) => (
          <Note as="li" key={t} className="!py-2.5 text-sm">
            {t}
          </Note>
        ))}
      </ul>
      <div className="mt-5">
        {state === "saved" ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <Mark kind="tick" className="text-good" /> Edity จำสไตล์นี้แล้ว ดูหรือแก้ได้ที่{" "}
            <Link href="/account" className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
              สิ่งที่ AI จำเกี่ยวกับคุณ
            </Link>
          </p>
        ) : user ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Button variant="sky" onClick={() => void save()} disabled={state === "saving"}>
              {state === "saving" ? "กำลังบันทึก…" : "จำสไตล์นี้ไว้ใช้ครั้งหน้า"}
            </Button>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink-2">
              <input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault(e.target.checked)} className="size-5 shrink-0 accent-[var(--ink)]" />
              ใช้เป็นสไตล์หลักเวลาไม่ได้ส่งคลิปตัวอย่าง
            </label>
            {state === "failed" && (
              <p role="alert" className="w-full text-sm text-bad">
                บันทึกไม่สำเร็จ ลองอีกครั้ง
              </p>
            )}
            {state === "plan" && (
              <p className="w-full max-w-[56ch] text-sm text-ink-2">
                แผนฟรีจำได้ 1 สไตล์ และใช้ไปแล้ว{" "}
                <button type="button" onClick={() => openCheckout({ kind: "pro_plan", heading: "Edity Pro", sub: "เก็บสไตล์แยกตามแบรนด์ได้หลายแบบ", onSuccess: () => void save() })} className="min-h-11 font-medium text-sky-deep hover:text-ink hover:underline">
                  ดูแพ็กเกจ Pro
                </button>{" "}
                หรือ{" "}
                <Link href="/account#memory" className="-my-3 inline-block py-3 font-medium text-sky-deep hover:text-ink hover:underline">
                  ลบสไตล์เดิม
                </Link>
              </p>
            )}
          </div>
        ) : (
          <p className="max-w-[60ch] text-sm text-ink-2">
            <a href={signInHref("/account")} target="_blank" rel="noreferrer" className="-my-3 inline-block py-3 font-medium text-sky-deep hover:text-ink hover:underline">
              เข้าสู่ระบบในแท็บใหม่
            </a>{" "}
            แล้วกลับมาที่หน้านี้ จะกดให้ Edity จำสไตล์นี้ไว้ได้ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ
          </p>
        )}
      </div>
    </Card>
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
