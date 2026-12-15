"use client";

/**
 * Chat history + the single in-flight AI job + interactive LLM_tool Q&A bridge,
 * shared by the quick-create screen and the editor's chat panel.
 */
import { create } from "zustand";
import { api, getToken, newRunId, setRun } from "../api/client";
import { useSession } from "../api/session";
import type { CreditSummary } from "../api/types";
import { useEditor } from "../editor/store";
import type { AITier, ClarifyAnswers } from "./contracts";
import { runAIRequest, type AIRunResult, type ClarifyRequest, type ClarifyResponse, type ConfirmProduct, type StepState, type StyleReference } from "./pipeline-client";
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
    };

interface ChatState {
  msgs: ChatMsg[];
  busy: boolean;
  /** Non-null while LLM2 ↔ LLM_tool is waiting for the user to tap their choices */
  pendingClarify: ClarifyRequest | null;
}

export const useAIChat = create<ChatState>(() => ({ msgs: [], busy: false, pendingClarify: null }));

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
  useAIChat.setState({ msgs: [], pendingClarify: null });
}

/**
 * Sends one request through the router (full edit or targeted patch).
 * `display` is what the chat shows; `prompt` (optional) is what the AI receives.
 */
export async function sendToAI(
  display: string,
  opts: {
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
  } = {},
): Promise<AIRunResult | null> {
  if (useAIChat.getState().busy || !display.trim()) return null;
  const uid = nextId++;
  const aid = nextId++;
  useAIChat.setState((s) => ({
    busy: true,
    pendingClarify: null,
    msgs: [...s.msgs, { id: uid, role: "user", text: display.trim(), context: opts.context }, { id: aid, role: "assistant", steps: [], done: false }],
  }));
  const patch = (fn: (m: Extract<ChatMsg, { role: "assistant" }>) => Partial<Extract<ChatMsg, { role: "assistant" }>>) =>
    useAIChat.setState((s) => ({ msgs: s.msgs.map((m) => (m.id === aid && m.role === "assistant" ? { ...m, ...fn(m) } : m)) }));
  abort = new AbortController();
  // every AI call of this request carries the same id, so it is one line in the credit history
  const runId = newRunId();
  setRun(runId);
  const ed = useEditor.getState();
  const askUser = (req: ClarifyRequest) =>
    new Promise<ClarifyResponse>((resolve, reject) => {
      if (abort?.signal.aborted) {
        reject(new DOMException("ยกเลิกแล้ว", "AbortError"));
        return;
      }
      clarifyResolver = resolve;
      clarifyRejecter = reject;
      useAIChat.setState({ pendingClarify: req });
    });
  try {
    if (opts.freePreview) await api("/v1/ai/preview", { method: "POST", signal: abort.signal });
    const result = await runAIRequest((opts.prompt ?? display).trim(), {
      signal: abort.signal,
      selection: opts.selection ?? ed.selection,
      playhead: ed.currentTime,
      full: opts.full,
      skipClarify: opts.skipClarify,
      tier: opts.tier,
      reference: opts.reference,
      onStyle: opts.onStyle,
      askUser,
      onStep: (st) =>
        patch((m) => {
          const i = m.steps.findIndex((x) => x.id === st.id);
          return { steps: i < 0 ? [...m.steps, st] : m.steps.map((x, j) => (j === i ? st : x)) };
        }),
    });
    patch(() => ({ result, done: true }));
    return result;
  } catch (e) {
    const err = e as Error;
    patch((m) => ({
      error: err.name === "AbortError" ? "ยกเลิกแล้ว" : err.message,
      done: true,
      steps: m.steps.map((x) => (x.status === "running" ? { ...x, status: "error" as const } : x)),
    }));
    if (err.name === "AbortError") return null;
    throw err;
  } finally {
    abort = null;
    clarifyResolver = null;
    clarifyRejecter = null;
    setRun(null);
    useAIChat.setState({ busy: false, pendingClarify: null });
    // what it cost and what is left, shown under the answer and in the header
    if (getToken())
      void api<CreditSummary>(`/v1/credits?run=${runId}`).then(
        (c) => {
          if (c.runSpent) patch(() => ({ credits: { spent: c.runSpent ?? 0, left: c.credits, free: c.free } }));
          useSession.setState((st) => (st.user ? { user: { ...st.user, credits: c.credits, status: c.status } } : {}));
        },
        () => undefined,
      );
  }
}
