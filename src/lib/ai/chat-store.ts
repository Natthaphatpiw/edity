"use client";

/**
 * Chat history + the single in-flight AI job + interactive LLM_tool Q&A bridge,
 * shared by the quick-create screen and the editor's chat panel.
 *
 * A request is written down as it goes (held-runs.ts). When the page was closed in the middle, `goOn`
 * runs it again under the same id: what was paid for is not paid for twice.
 */
import { create } from "zustand";
import { aiStatus, resultExpired, setJournal } from "../api/ai";
import { ApiError, api, getToken, needsSignIn, outOfCredits, setRun } from "../api/client";
import { useSession } from "../api/session";
import type { AIJob, CreditSummary } from "../api/types";
import { saveProject } from "../editor/persist";
import { useEditor } from "../editor/store";
import type { AITier, ClarifyAnswers } from "./contracts";
import { alone, filesOf, forget, freshRun, inThai, journalOf, keep, keepNew, look, newRun, useHeldRuns, type Desk, type HeldFiles, type HeldRun, type RunView } from "./held-runs";
import { handedOverlays } from "./overlays";
import { handedPictures } from "./pictures";
import { aiMemory, putAIMemory, runAIRequest, type AIRunResult, type ClarifyRequest, type ClarifyResponse, type ConfirmProduct, type StepState, type StyleReference } from "./pipeline-client";
import type { StyleDNA } from "./reference";

export type ChatMsg =
  | { id: number; role: "user"; text: string; context?: string }
  | {
      id: number;
      role: "assistant";
      steps: StepState[];
      result?: AIRunResult;
      error?: string;
      done: boolean;
      /** what this request used, once it has ended (`free`: a trial account, nothing was taken) */
      credits?: { spent: number; left: number; free: boolean };
      /** it was begun before the page was closed */
      resumed?: boolean;
      /** it stopped and can go on: what is kept of it */
      held?: RunView;
    };

interface ChatState {
  msgs: ChatMsg[];
  busy: boolean;
  /** Non-null while LLM2 ↔ LLM_tool is waiting for the user to tap their choices */
  pendingClarify: ClarifyRequest | null;
  /** the request in progress is kept: the page may be closed, and it goes on later */
  held: boolean;
}

export const useAIChat = create<ChatState>(() => ({ msgs: [], busy: false, pendingClarify: null, held: false }));

let nextId = 1;
let abort: AbortController | null = null;
let clarifyResolver: ((res: ClarifyResponse) => void) | null = null;
let clarifyRejecter: ((err: Error) => void) | null = null;

export function submitClarify(answers: ClarifyAnswers, extraNote?: string, customAnswers?: Record<string, string>, products?: ConfirmProduct[]) {
  const resolve = clarifyResolver;
  clarifyResolver = null;
  clarifyRejecter = null;
  useAIChat.setState({ pendingClarify: null });
  resolve?.({ answers, extraNote: extraNote?.trim() || undefined, customAnswers, products });
}

export function skipClarifyWithDefaults() {
  const req = useAIChat.getState().pendingClarify;
  const answers: ClarifyAnswers = {};
  if (req) {
    for (const q of req.clarify.questions) {
      if (q.inputType === "slider" && q.slider) {
        answers[q.id] = q.slider.defaultValue;
      } else if (q.inputType === "multi") {
        const recs = (q.options ?? []).filter((o) => o.recommended).map((o) => o.id);
        answers[q.id] = recs;
      } else {
        const opts = q.options ?? [];
        const rec = opts.find((o) => o.recommended) ?? opts[0];
        if (rec) answers[q.id] = [rec.id];
      }
    }
  }
  const resolve = clarifyResolver;
  clarifyResolver = null;
  clarifyRejecter = null;
  useAIChat.setState({ pendingClarify: null });
  resolve?.({ answers, skipped: true });
}

export function stopAI() {
  abort?.abort();
  if (clarifyRejecter) {
    const rej = clarifyRejecter;
    clarifyResolver = null;
    clarifyRejecter = null;
    useAIChat.setState({ pendingClarify: null });
    rej(new DOMException("ยกเลิกแล้ว", "AbortError"));
  }
}

export function clearChat() {
  if (useAIChat.getState().busy) return;
  last = null;
  useAIChat.setState({ msgs: [], pendingClarify: null });
}

interface SendOptions {
  prompt?: string;
  context?: string;
  selection?: string[];
  full?: boolean;
  skipClarify?: boolean;
  tier?: AITier;
  reference?: StyleReference;
  onStyle?: (dna: StyleDNA) => void;
  /** the free look at the first seconds: the server has to open it for this run first */
  freePreview?: boolean;
  /** the Studio's own state, so that its page can go on after it was closed */
  studio?: { desk: Desk; footage?: File[] };
}

/**
 * Sends one request through the router (full edit or targeted patch).
 * `display` is what the chat shows; `prompt` (optional) is what the AI receives.
 */
export async function sendToAI(display: string, opts: SendOptions = {}): Promise<AIRunResult | null> {
  if (useAIChat.getState().busy || !display.trim()) return null;
  const ed = useEditor.getState();
  const ref = opts.reference;
  const run = newRun({
    where: opts.studio ? "studio" : "editor",
    display: display.trim(),
    prompt: (opts.prompt ?? display).trim(),
    context: opts.context,
    selection: opts.selection ?? ed.selection,
    playhead: ed.currentTime,
    full: opts.full,
    skipClarify: opts.skipClarify,
    tier: opts.tier,
    freePreview: opts.freePreview,
    reference: ref?.kind === "file" ? { kind: "file", duration: ref.duration } : ref,
    desk: opts.studio?.desk,
    project: ed.project,
    handed: { pictures: handedPictures(ed.project).map((a) => a.id), overlays: handedOverlays(ed.project).map((a) => a.id) },
    memory: aiMemory(),
  });
  return execute(run, { files: { reference: ref?.kind === "file" ? ref.file : undefined, footage: opts.studio?.footage }, onStyle: opts.onStyle });
}

/** the request that is running in this tab, for a page that opens while it does */
let live: { id: string; result: Promise<AIRunResult | null> } | null = null;
/** the request made last. The Studio keeps it until its video exists */
let last: string | null = null;
export const lastRun = () => last;

/**
 * Goes on with a request that was cut short. The project it belongs to has to be in the editor already.
 * Steps that were paid for come back from the server at no cost.
 */
export async function goOn(view: RunView, opts: Pick<SendOptions, "onStyle"> = {}): Promise<AIRunResult | null> {
  if (live?.id === view.run.id) return live.result;
  if (useAIChat.getState().busy) return null;
  putAIMemory(view.run.memory);
  return execute(view.run, { files: await filesOf(view.run), onStyle: opts.onStyle, known: view.jobs });
}

/** does a request again from the start, after the server let go of what was paid for. It costs credits again */
export async function startOver(view: RunView, opts: Pick<SendOptions, "onStyle"> = {}): Promise<AIRunResult | null> {
  if (useAIChat.getState().busy) return null;
  putAIMemory(view.run.memory);
  const files = await filesOf(view.run);
  const run = freshRun(view.run);
  await forget(view.run.id);
  return execute(run, { files, onStyle: opts.onStyle });
}

/** the chat without what it shows of one request */
const without = (msgs: ChatMsg[], runId: string) => {
  const ofRun = (m?: ChatMsg) => m?.role === "assistant" && m.held?.run.id === runId;
  return msgs.filter((m, i) => !ofRun(m) && !(m.role === "user" && ofRun(msgs[i + 1])));
};

/** puts a request that stopped into the chat, with what happened and a way to go on */
export function showStopped(view: RunView) {
  if (useAIChat.getState().busy || view.state === "going" || view.state === "ready") return;
  const { run } = view;
  const error =
    view.state === "expired"
      ? "ผลงานนี้เก็บไว้ครบ 7 วันแล้ว"
      : view.state === "offline"
        ? "ติดต่อเซิร์ฟเวอร์ไม่ได้ งานที่ค้างไว้ยังอยู่ ตรวจอินเทอร์เน็ตแล้วลองใหม่"
        : view.state === "lost"
          ? "ไม่พบไฟล์คลิปของงานนี้ในเบราว์เซอร์"
          : (run.stopped?.message ?? "งานนี้หยุดไปก่อนเสร็จ");
  useAIChat.setState((s) => ({
    msgs: [
      ...without(s.msgs, run.id),
      { id: nextId++, role: "user", text: run.display, context: run.context },
      { id: nextId++, role: "assistant", steps: [], done: true, error, held: view },
    ],
  }));
}

/** a request the creator chose to go on with, for the editor to pick up when it opens */
let wanted: string | null = null;
export const wantHeld = (id: string) => {
  wanted = id;
};

/**
 * The editor opened a project: a request that was under way on it goes on, one that stopped is shown with a
 * way to go on. Says whether there was one.
 */
export async function goOnHere(): Promise<boolean> {
  if (!getToken() || useAIChat.getState().busy) return false;
  const views = await useHeldRuns.getState().refresh();
  const project = useEditor.getState().project;
  const has = new Set(project.assets.map((a) => a.id));
  // the first project of a new visitor always has the same id: its clips tell it apart
  const mine = views.filter((v) => v.run.where === "editor" && v.run.project.id === project.id && v.run.project.assets.every((a) => has.has(a.id)));
  const view = mine.find((v) => v.run.id === wanted) ?? mine[0];
  const chosen = !!view && view.run.id === wanted;
  wanted = null;
  if (!view || useAIChat.getState().busy) return false;
  if (view.state === "going" || view.state === "ready" || (chosen && (view.state === "failed" || view.state === "credits"))) void goOn(view).catch(() => undefined);
  else if (chosen && view.state === "expired") void startOver(view).catch(() => undefined);
  else showStopped(view);
  return true;
}

async function execute(run: HeldRun, o: { files: HeldFiles; onStyle?: (dna: StyleDNA) => void; known?: AIJob[] }): Promise<AIRunResult | null> {
  const uid = nextId++;
  const aid = nextId++;
  const resumed = !!o.known;
  useAIChat.setState((s) => ({
    busy: true,
    held: false,
    pendingClarify: null,
    msgs: [
      // the same request, shown before as stopped
      ...without(s.msgs, run.id),
      { id: uid, role: "user", text: run.display, context: run.context },
      { id: aid, role: "assistant", steps: [], done: false, resumed },
    ],
  }));
  const result = alone(run.id, () => work(run, aid, { ...o, resumed }));
  const settled = result.then((r) => {
    if (r !== "elsewhere") return r;
    // another tab got to it first: nothing happens here
    useAIChat.setState((s) => ({ busy: false, msgs: s.msgs.filter((m) => m.id !== uid && m.id !== aid) }));
    return null;
  });
  live = { id: run.id, result: settled };
  last = run.id;
  try {
    return await settled;
  } finally {
    live = null;
    void useHeldRuns.getState().refresh();
  }
}

async function work(run: HeldRun, aid: number, o: { files: HeldFiles; onStyle?: (dna: StyleDNA) => void; known?: AIJob[]; resumed: boolean }): Promise<AIRunResult | null> {
  const patch = (fn: (m: Extract<ChatMsg, { role: "assistant" }>) => Partial<Extract<ChatMsg, { role: "assistant" }>>) =>
    useAIChat.setState((s) => ({ msgs: s.msgs.map((m) => (m.id === aid && m.role === "assistant" ? { ...m, ...fn(m) } : m)) }));
  abort = new AbortController();
  // every AI call of this request carries the same id, so it is one line in the credit history
  setRun(run.id);
  const askUser = async (req: ClarifyRequest) => {
    // answered before the page was closed: the same questions come back from the server
    const round = req.clarify.questions.length ? "clarify" : "products";
    if (run.answers[round]) return run.answers[round];
    const answer = await new Promise<ClarifyResponse>((resolve, reject) => {
      if (abort?.signal.aborted) {
        reject(new DOMException("ยกเลิกแล้ว", "AbortError"));
        return;
      }
      clarifyResolver = resolve;
      clarifyRejecter = reject;
      useAIChat.setState({ pendingClarify: req });
    });
    run.answers[round] = answer;
    changed();
    return answer;
  };
  const changed = () => {
    if (useAIChat.getState().held) void keep(run);
  };
  /** whether this request can go on later: the server has to know how, and this browser has to have room */
  let kept = Promise.resolve(o.resumed);
  try {
    const status = await aiStatus(o.resumed);
    // without `resume` the server would do, and charge, every step again
    if (o.resumed && !(status.configured && status.resume)) throw new ApiError(0, "ติดต่อเซิร์ฟเวอร์ไม่ได้ งานที่ค้างไว้ยังอยู่ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
    if (status.configured && status.resume && getToken()) {
      run.stopped = undefined;
      setJournal(journalOf(run, o.known ?? [], changed));
      // written beside the work: storing a large clip must not hold up the start
      if (!o.resumed) kept = keepNew(run, o.files);
      void kept.then((ok) => {
        if (!ok || live?.id !== run.id) return;
        useAIChat.setState({ held: true });
        changed();
      });
    }
    // a preview that was opened before stays open for its run
    if (run.freePreview) await api("/v1/ai/preview", { method: "POST", signal: abort.signal }).catch((e) => (o.resumed ? undefined : Promise.reject(e)));
    const reference: StyleReference | undefined =
      run.reference?.kind === "file" ? (o.files.reference ? { kind: "file", file: o.files.reference, duration: run.reference.duration } : undefined) : run.reference;
    const result = await runAIRequest(run.prompt, {
      signal: abort.signal,
      selection: run.selection,
      playhead: run.playhead,
      full: run.full,
      skipClarify: run.skipClarify,
      tier: run.tier,
      reference,
      onStyle: o.onStyle,
      askUser,
      resumed: o.resumed,
      onStep: (st) =>
        patch((m) => {
          const i = m.steps.findIndex((x) => x.id === st.id);
          return { steps: i < 0 ? [...m.steps, st] : m.steps.map((x, j) => (j === i ? st : x)) };
        }),
    });
    patch(() => ({ result, done: true }));
    // the editor's clip is saved, so the request is finished. The Studio still has to make the video: it lets go itself
    if ((await kept) && run.where === "editor" && (await saveProject(useEditor.getState().project))) await forget(run.id);
    return result;
  } catch (e) {
    const err = e as Error;
    const message = inThai(e);
    const cancelled = err.name === "AbortError";
    let held: RunView | undefined;
    const stored = await kept;
    if (cancelled || (!Object.keys(run.jobs).length && !o.resumed)) await forget(run.id);
    else if (stored) {
      const expired = resultExpired(e);
      // signing in again or a lost connection is no reason to ask: it simply goes on next time
      const reason = expired ? "expired" : outOfCredits(e) ? "credits" : needsSignIn(e) || (e instanceof ApiError && e.status === 0) ? undefined : "failed";
      run.stopped = reason && { reason, message };
      await keep(run);
      held = await look(run);
    }
    patch((m) => ({
      error: cancelled ? "ยกเลิกแล้ว" : message,
      done: true,
      held,
      steps: m.steps.map((x) => (x.status === "running" ? { ...x, status: "error" as const } : x)),
    }));
    if (cancelled) return null;
    throw err;
  } finally {
    abort = null;
    clarifyResolver = null;
    clarifyRejecter = null;
    setRun(null);
    setJournal(null);
    useAIChat.setState({ busy: false, held: false, pendingClarify: null });
    // what it cost and what is left, shown under the answer and in the header
    if (getToken())
      void api<CreditSummary>(`/v1/credits?run=${run.id}`).then(
        (c) => {
          if (c.runSpent) patch(() => ({ credits: { spent: c.runSpent ?? 0, left: c.credits, free: c.free } }));
          useSession.setState((st) => (st.user ? { user: { ...st.user, credits: c.credits, status: c.status } } : {}));
        },
        () => undefined,
      );
  }
}
