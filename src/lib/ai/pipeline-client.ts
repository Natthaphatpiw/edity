"use client";

/**
 * Browser-side orchestrator of the AI editor:
 *
 *  0. signal pass (local)            – exact silences per asset
 *  0.5 style  /v1/ai/style-reference – (optional) the creator's own edited clip → StyleDNA
 *  1. LLM1   /v1/ai/refine           – prompt → CreativeBrief
 *  1.5 LLM1.5 /v1/ai/analyze         – one Gemini upload per asset, then 2-min chunks in parallel → merge
 *  1.8 clarify /v1/ai/clarify        – a few tap-to-answer questions (skipped when only a reference is given)
 *  2. LLM2   /v1/ai/plan             – EditScript draft
 *  3. LLM3   /v1/ai/review           – QA'd EditScript
 *  4. validator (+1 repair round with LLM3) → compiler → one undoable commit
 *
 * All /v1 calls go to edity_backend (NEXT_PUBLIC_API_URL). When the backend has no
 * GEMINI_API_KEY or can't be reached, the same contracts come from the local planner.
 */
import { useEditor, type AssetSignals } from "../editor/store";
import { analyzeAudio } from "../editor/audio-analysis";
import { blobForAsset } from "../editor/persist";
import { mainTrack, projectDuration } from "../editor/ops";
import type { ImageCredit, MediaAsset, Project } from "../editor/types";
import {
  DEFAULT_AI_TIER,
  type AITier,
  type AssetUnderstanding,
  type ChunkAnalysis,
  type ClarifyAnswers,
  type ClarifyPayload,
  type CreativeBrief,
  type EditScript,
  type OverlayClipInfo,
  type PictureInfo,
  type PlannerAssessment,
  type ReviseResult,
  type UserPreferences,
  type VideoUnderstanding,
} from "./contracts";
import { chunkWindows, compact, mergeChunks } from "./merge";
import { compileScript, validateScript, type CompileStats } from "./compiler";
import { surfaceFor } from "./catalog";
import { localBrief, localPlan } from "./local-planner";
import { applyPatches, timelineContext } from "./revise";
import { styleToPreferences, type StyleDNA } from "./reference";
import { ApiError, aiBlocked, api, getToken, needsSignIn, outOfCredits } from "../api/client";
import { aiStatus, runAI, type AIStatus } from "../api/ai";
import { blobFileName, uploadStatus, uploadToBlob } from "../api/blob-upload";
import { rememberEdit, rememberRequest } from "../api/session";
import { forPlanner, handedPictures, readPictures, settleUserPictures } from "./pictures";
import { forPlannerOverlays, handedOverlays, readOverlays, settleUserOverlays } from "./overlays";
import { checkPlan } from "./plan-check";
import { holdWish } from "./cards";

export type StepId = "signals" | "style" | "refine" | "analyze" | "clarify" | "plan" | "review" | "images" | "apply" | "revise" | "render";
export type StepStatus = "pending" | "running" | "done" | "error" | "skipped";
export interface StepState {
  id: StepId;
  label: string;
  status: StepStatus;
  detail?: string;
  progress?: { done: number; total: number };
}

export const STEP_LABELS: Record<StepId, string> = {
  signals: "ฟังเสียง หาช่วงเงียบ",
  style: "อ่านสไตล์จากคลิปตัวอย่าง",
  refine: "เข้าใจสิ่งที่คุณต้องการ",
  analyze: "ดูคลิปทีละช่วง ถอดเสียงพูด",
  clarify: "ถามความต้องการเพิ่มเติม",
  plan: "วางแผนการตัดต่อ",
  review: "ตรวจงาน + เช็กคำต้องห้าม",
  images: "หาภาพประกอบ",
  apply: "ประกอบคลิปลงไทม์ไลน์",
  revise: "อ่านคำขอ หาจุดที่ต้องแก้",
  render: "สร้างไฟล์วิดีโอ",
};

/** which model does what — shown as a small tag for curious users */
export const STEP_TAGS: Partial<Record<StepId, string>> = {
  style: "LLM_style",
  refine: "LLM1",
  analyze: "LLM1.5",
  clarify: "LLM_tool",
  plan: "LLM2",
  review: "LLM3",
  images: "image tool",
  revise: "AI",
};

/** a product the video reader named, shown to the creator to confirm or correct before the cut */
export interface ConfirmProduct {
  key: string;
  brand: string;
  name: string;
  /** seconds into the source where it is first talked about */
  at: number;
}

export interface ClarifyRequest {
  clarify: ClarifyPayload;
  videoSummary: string;
  /** products read from the footage: brand and name get burned into the video, so the creator checks them */
  products?: ConfirmProduct[];
}
export interface ClarifyResponse {
  answers: ClarifyAnswers;
  extraNote?: string;
  customAnswers?: Record<string, string>;
  /** the products as the creator confirmed or corrected them */
  products?: ConfirmProduct[];
  skipped?: boolean;
}

const productKey = (brand: string, name: string) => `${brand}|${name}`.toLowerCase().replace(/\s+/g, " ").trim();

/** the products the reader named, once each, in the order they come up */
export function productsToConfirm(u: VideoUnderstanding | null): ConfirmProduct[] {
  const out = new Map<string, ConfirmProduct>();
  for (const a of u ?? [])
    for (const p of a.products ?? []) {
      const brand = (p.brand ?? "").trim(),
        name = (p.name ?? "").trim();
      if (!brand && !name) continue;
      const key = productKey(brand, name);
      if (!out.has(key)) out.set(key, { key, brand, name, at: p.start });
    }
  return [...out.values()].slice(0, 12);
}

/** writes the creator's corrections back into what the reader saw, so every later stage uses them */
export function applyProductFixes(u: VideoUnderstanding | null, fixes: ConfirmProduct[] | undefined): VideoUnderstanding | null {
  if (!u || !fixes?.length) return u;
  const byKey = new Map(fixes.map((f) => [f.key, f]));
  return u.map((a) => ({
    ...a,
    products: (a.products ?? []).map((p) => {
      const f = byKey.get(productKey(p.brand ?? "", p.name ?? ""));
      return f ? { ...p, brand: f.brand.trim().slice(0, 60), name: f.name.trim().slice(0, 100) } : p;
    }),
  }));
}

/** a clip the creator edited before; either a file to read now or a style already read/saved */
export type StyleReference = { kind: "file"; file: File; duration: number } | { kind: "saved"; dna: StyleDNA; name: string };

export interface PipelineResult {
  mode: "gemini" | "local";
  /** stages that Gemini could not do (busy / error) and the local planner covered instead */
  fallbacks: StepId[];
  /** why each fallback happened (technical; shown in the editor chat details) */
  fallbackReasons: string[];
  /** the prompt this edit was made from (used for "try again with Gemini") */
  prompt: string;
  brief: CreativeBrief;
  preferences?: UserPreferences | null;
  /** style read from the reference clip (when one was given) */
  style?: StyleDNA | null;
  understanding: VideoUnderstanding | null;
  script: EditScript;
  stats: CompileStats;
  warnings: string[];
  /** where each illustration came from (to credit under the post) */
  credits: ImageCredit[];
}

export { aiStatus, type AIStatus };

/**
 * Errors that end the whole run instead of falling back to the local planner: cancelled,
 * signed out (the AI needs an account), out of credits, or the account is paused. A fallback cut would hide
 * the real reason behind a worse clip.
 */
const stopsRun = (e: unknown) => (e as Error).name === "AbortError" || needsSignIn(e) || outOfCredits(e) || aiBlocked(e);

/**
 * One AI stage on the backend: a queued job when the backend has the queue on, else a direct
 * POST /v1/ai/<stage>. The session token goes along, so the creator's memory reaches the prompts.
 */
function post<T>(stage: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  return runAI<T>(stage, body, signal);
}

/* ---------------- Gemini file cache (files live 48h on Gemini) ---------------- */
type GemFile = {
  uri: string;
  mimeType: string;
  name: string;
  uploadedAt: number;
};
const FILES_KEY = "edity:gemini-files";
function readFiles(): Record<string, GemFile> {
  try {
    return JSON.parse(localStorage.getItem(FILES_KEY) || "{}");
  } catch {
    return {};
  }
}
function cachedFile(key: string): GemFile | null {
  const f = readFiles()[key];
  return f && Date.now() - f.uploadedAt < 46 * 3600 * 1000 ? f : null;
}
function rememberFile(assetId: string, f: GemFile) {
  const all = readFiles();
  all[assetId] = f;
  localStorage.setItem(FILES_KEY, JSON.stringify(all));
}

/** The API on Vercel refuses request bodies over 4.5 MB, so bigger clips go browser → Blob → Gemini. */
const DIRECT_MAX = 4 * 1024 * 1024;

type Uploaded = { uri: string; mimeType: string; name: string; state?: string };

const aborted = () => new DOMException("ยกเลิกแล้ว", "AbortError");
function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), reject(aborted())), { once: true });
  });
}

/** Gemini processes a video for a while after the upload; the stages can use it once ACTIVE. */
async function untilActive(file: Uploaded, signal?: AbortSignal): Promise<Uploaded> {
  const id = encodeURIComponent(file.name.replace(/^files\//, ""));
  const deadline = Date.now() + 10 * 60_000;
  let f = file;
  while (f.state && f.state !== "ACTIVE") {
    if (Date.now() > deadline) throw new Error("Gemini ใช้เวลาเตรียมคลิปนานเกินไป ลองคลิปที่สั้นลง");
    await wait(3000, signal);
    f = await api<Uploaded>(`/v1/ai/files/${id}`, { signal });
  }
  return f;
}

async function uploadBlob(key: string, blob: Blob, name: string, signal?: AbortSignal): Promise<GemFile> {
  const cached = cachedFile(key);
  if (cached) return cached;
  const inferredMime = /\.mov$/i.test(name) ? "video/quicktime" : /\.webm$/i.test(name) ? "video/webm" : "video/mp4";
  const mimeType = blob.type && blob.type !== "application/octet-stream" ? blob.type : inferredMime;
  const staging = blob.size > DIRECT_MAX ? await uploadStatus() : null;
  let j: Uploaded;
  if (staging?.ready) {
    if (blob.size > staging.maxBytes) throw new Error(`คลิปใหญ่เกิน ${Math.round(staging.maxBytes / 1048576)} MB ลองตัดให้สั้นลง`);
    let blobUrl: string;
    try {
      blobUrl = await uploadToBlob(`${staging.prefix}/ai/${blobFileName(name, "clip")}`, blob, { status: staging, clientPayload: { kind: "ai" }, contentType: mimeType, signal });
    } catch (e) {
      if (signal?.aborted) throw aborted();
      console.warn("[ai] blob upload failed", e);
      // the Blob SDK hides the server's status; a session that ended is the one cause the
      // creator can fix, so ask (api() forgets a rejected token)
      if (await api("/v1/auth/me").then(() => false, needsSignIn)) throw new ApiError(401, "เข้าสู่ระบบอีกครั้งก่อนให้ Edity ตัดคลิป", "signin");
      throw new Error("อัปโหลดคลิปไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
    }
    // the hand-off Blob → Gemini runs as a queued job when the queue is on
    j = await runAI<Uploaded>("upload", { blobUrl, name, mimeType }, signal);
  } else {
    // small clip, or a backend without Blob (local dev runs on Node, which has no body limit)
    const form = new FormData();
    form.append("file", blob, name);
    form.append("mimeType", mimeType);
    form.append("name", name);
    j = await api<Uploaded>("/v1/ai/upload", { form, signal });
  }
  const ready = await untilActive(j, signal);
  const f = { uri: ready.uri, mimeType: ready.mimeType, name: ready.name, uploadedAt: Date.now() };
  rememberFile(key, f);
  return f;
}

async function uploadAsset(asset: MediaAsset, signal?: AbortSignal): Promise<GemFile> {
  if (cachedFile(asset.id)) return cachedFile(asset.id)!;
  return uploadBlob(asset.id, await blobForAsset(asset.id, asset.url), asset.name, signal);
}

/**
 * Reads the style of a clip the creator edited before. The reference never goes on the
 * timeline; it is only shown to the AI as an example.
 */
export async function readStyleReference(file: File, duration: number, opts: { note?: string; tier?: AITier; signal?: AbortSignal } = {}): Promise<StyleDNA> {
  const key = `ref:${file.name}:${file.size}:${file.lastModified}`;
  const f = await uploadBlob(key, file, file.name, opts.signal);
  const r = await post<{ dna: StyleDNA }>(
    "style-reference",
    { file: { uri: f.uri, mimeType: f.mimeType }, name: file.name, duration, note: opts.note, tier: opts.tier ?? DEFAULT_AI_TIER },
    opts.signal,
  );
  return r.dna;
}

/* ---------------- helpers ---------------- */
async function signalsFor(asset: MediaAsset): Promise<AssetSignals | null> {
  const s = useEditor.getState().signals[asset.id];
  if (s && s !== "pending") return s;
  const sig = await analyzeAudio(asset.id, asset.url);
  if (sig) useEditor.getState().setSignals(asset.id, sig);
  return sig;
}

/** Video assets the AI should edit on the main track (excludes secondary overlay videos handed separately). */
function sourceAssets(p: Project): MediaAsset[] {
  const main = mainTrack(p);
  const overlayIds = new Set(handedOverlays(p).map((a) => a.id));
  const onMain = [
    ...new Set(
      p.clips
        .filter((c) => c.trackId === main.id && c.type === "video")
        .sort((a, b) => a.start - b.start)
        .map((c) => (c as { assetId: string }).assetId),
    ),
  ];
  const assets = onMain.map((id) => p.assets.find((a) => a.id === id)).filter((a): a is MediaAsset => !!a && a.kind === "video");
  return assets.length ? assets : p.assets.filter((a) => a.kind === "video" && a.source === "upload" && !overlayIds.has(a.id));
}

/** Make sure every source video is on the main track once (the AI rebuilds from sources). */
function ensureOnMain(p: Project, assets: MediaAsset[]): Project {
  const main = mainTrack(p);
  if (p.clips.some((c) => c.trackId === main.id)) return p;
  let t = 0;
  const clips = assets.map((a) => {
    const c = {
      id: `clp_src_${a.id}`,
      type: "video" as const,
      trackId: main.id,
      assetId: a.id,
      start: t,
      duration: a.duration,
      trimStart: 0,
      speed: 1,
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
    };
    t += a.duration;
    return c;
  });
  return {
    ...p,
    clips: [...p.clips, ...(clips as unknown as Project["clips"])],
  };
}

function projectContext(p: Project, assets: MediaAsset[]) {
  const main = mainTrack(p);
  return compact({
    aspectRatio: p.aspectRatio,
    currentDuration: projectDuration(p),
    sourceVideos: assets.map((a) => ({
      assetId: a.id,
      name: a.name,
      duration: a.duration,
      width: a.width,
      height: a.height,
      hasAudio: a.hasAudio,
    })),
    currentMainTrack: p.clips
      .filter((c) => c.trackId === main.id && c.type === "video")
      .sort((a, b) => a.start - b.start)
      .map((c) => {
        const v = c as { assetId: string; trimStart: number; speed: number };
        return {
          assetId: v.assetId,
          from: v.trimStart,
          to: v.trimStart + c.duration * v.speed,
          timelineStart: c.start,
        };
      }),
    otherClips: p.clips
      .filter((c) => c.trackId !== main.id && !c.aiNote)
      .map((c) => ({
        type: c.type,
        start: c.start,
        duration: c.duration,
        text: c.type === "text" ? c.text : undefined,
      })),
  });
}

async function pool<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/**
 * What is said in one short clip, line by line (seconds on that clip). Used outside the edit
 * pipeline, for openings added to a finished clip. Costs credits like reading footage does.
 */
export async function readSpeech(asset: MediaAsset, opts: { tier?: AITier; signal?: AbortSignal } = {}): Promise<ChunkAnalysis["transcript"]> {
  const f = await uploadAsset(asset, opts.signal);
  const signals = await analyzeAudio(asset.id, asset.url);
  const parts = await pool(chunkWindows(asset.duration), 3, async (win) => {
    const r = await post<{ analysis: ChunkAnalysis }>(
      "analyze",
      {
        file: { uri: f.uri, mimeType: f.mimeType },
        assetName: asset.name,
        start: win.start,
        end: win.end,
        duration: asset.duration,
        silences: compact((signals?.silences ?? []).filter((s) => s.end > win.start && s.start < win.end)),
        brief: localBrief(""),
        fps: 1,
        tier: opts.tier ?? "balanced",
      },
      opts.signal,
    );
    return { win, analysis: r.analysis };
  });
  return mergeChunks({ assetId: asset.id, assetName: asset.name, duration: asset.duration, signalSilences: signals?.silences ?? [] }, parts).transcript.filter((l) => l.text.trim() && l.end > l.start);
}

/* ---------------- session memory for follow-up requests ---------------- */
type Memory = {
  key: string;
  brief: CreativeBrief;
  understanding: VideoUnderstanding | null;
  preferences?: UserPreferences | null;
  style?: StyleDNA | null;
  tier?: AITier;
  /** the user asked for the product name to stay up: a follow-up cut keeps that */
  holdCards?: boolean;
};
const MEMORY_KEY = "edity:ai-memory";
let memory: Memory | null = null;
function loadMemory(): Memory | null {
  if (memory) return memory;
  try {
    memory = JSON.parse(localStorage.getItem(MEMORY_KEY) || "null");
  } catch {
    memory = null;
  }
  return memory;
}
function saveMemory(m: Memory) {
  memory = m;
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(m));
  } catch {
    /* quota — keep in memory only */
  }
}
export function resetAIMemory() {
  memory = null;
  localStorage.removeItem(MEMORY_KEY);
}

/* ---------------- main entry ---------------- */
export async function runAIEdit(
  prompt: string,
  opts: {
    onStep: (s: StepState) => void;
    signal?: AbortSignal;
    forceLocal?: boolean;
    /** interactive LLM2 ↔ LLM_tool Q&A callback (returns user's chosen options) */
    askUser?: (req: ClarifyRequest) => Promise<ClarifyResponse>;
    skipClarify?: boolean;
    /** quality tier ("pro" default vs "balanced") */
    tier?: AITier;
    /** edit in the style of a clip the creator made before */
    reference?: StyleReference;
    /** called once the reference has been read (to offer "remember this style") */
    onStyle?: (dna: StyleDNA) => void;
  },
): Promise<PipelineResult> {
  const { onStep, signal } = opts;
  const tier: AITier = opts.tier ?? loadMemory()?.tier ?? DEFAULT_AI_TIER;
  const step = (id: StepId, status: StepStatus, detail?: string, progress?: StepState["progress"]) =>
    onStep({ id, label: STEP_LABELS[id], status, detail, progress });
  const abortCheck = () => {
    if (signal?.aborted) throw new DOMException("ยกเลิกแล้ว", "AbortError");
  };

  const project = useEditor.getState().project;
  const assets = sourceAssets(project);
  if (assets.length === 0) throw new Error("ยังไม่มีวิดีโอในโปรเจกต์ — อัปโหลดคลิปก่อน แล้วค่อยสั่ง AI นะครับ");
  const key = assets.map((a) => a.id).join("|");
  const followUp = loadMemory()?.key === key && !opts.reference;
  const userPrompt = prompt.trim();
  if (!userPrompt && !opts.reference) throw new Error("พิมพ์บอกสิ่งที่อยากได้ หรือใส่คลิปตัวอย่างก่อน");
  const stepIds: StepId[] = ["signals", ...(opts.reference ? (["style"] as StepId[]) : []), "refine", "analyze", "clarify", "plan", "review", "apply"];
  stepIds.forEach((id) => step(id, "pending"));

  const status = opts.forceLocal ? { configured: false, models: {} } : await aiStatus();
  const mode: PipelineResult["mode"] = status.configured ? "gemini" : "local";
  // checked before the slow steps (listening, uploading) so a signed-out creator isn't kept waiting
  if (mode === "gemini" && !getToken()) throw new ApiError(401, "เข้าสู่ระบบก่อนให้ Edity ตัดคลิป", "signin");

  // 0 — deterministic signal pass
  const warnings: string[] = [];

  // the user's own pictures & secondary overlay videos are read in parallel while the main clip is watched
  const ownPictures = handedPictures(project);
  let pictureNotes = new Map<string, PictureInfo>();
  const reading =
    mode === "gemini" && ownPictures.length
      ? readPictures(ownPictures, userPrompt, signal, tier).then(
          (notes) => ({ notes, error: null as unknown }),
          (error: unknown) => ({ notes: null, error }),
        )
      : null;
  let picturesSettled = false;
  const picturesRead = async () => {
    const r = await reading;
    if (!r || picturesSettled) return;
    picturesSettled = true;
    if (r.notes) pictureNotes = r.notes;
    else if (stopsRun(r.error)) throw r.error;
    else warnings.push(`อ่านรูปของคุณไม่สำเร็จ จึงวางรูปตามจังหวะคลิปแทน: ${(r.error as Error).message}`);
  };

  const ownOverlays = handedOverlays(project);
  let overlayNotes = new Map<string, OverlayClipInfo>();
  const readingOverlays =
    mode === "gemini" && ownOverlays.length
      ? readOverlays(ownOverlays, uploadAsset, userPrompt, signal, tier).then(
          (notes) => ({ notes, error: null as unknown }),
          (error: unknown) => ({ notes: null, error }),
        )
      : null;
  let overlaysSettled = false;
  const overlaysRead = async () => {
    const r = await readingOverlays;
    if (!r || overlaysSettled) return;
    overlaysSettled = true;
    if (r.notes) overlayNotes = r.notes;
    else if (stopsRun(r.error)) throw r.error;
    else warnings.push(`วิเคราะห์คลิปเสริมไม่สำเร็จ จึงวางคลิปรองตามจังหวะคลิปแทน: ${(r.error as Error).message}`);
  };
  step("signals", "running");
  const signals: Record<string, AssetSignals | undefined> = {};
  const audioProblemNames: string[] = [];
  for (const a of assets) {
    const sig = (await signalsFor(a)) ?? undefined;
    signals[a.id] = sig;
    if (a.hasAudio === false || !sig || sig.audioIssue === "no-audio") {
      audioProblemNames.push(a.name);
      warnings.push(
        `ไฟล์ "${a.name}" ไม่มีเสียงหรือเสียงเงียบสนิท — ระบบข้ามการตัดช่วงเงียบอัตโนมัติ กรุณาตรวจสอบเสียงของไฟล์ต้นฉบับ`,
      );
    } else if (sig.audioIssue === "too-quiet") {
      audioProblemNames.push(a.name);
      warnings.push(
        `ไฟล์ "${a.name}" มีเสียงต้นฉบับเบาผิดปกติ (พีค ${sig.peakDb ?? "?"} dBFS) — ระบบข้ามการตัดช่วงเงียบอัตโนมัติเพื่อไม่ให้ตัดพลาด แนะนำให้ตรวจสอบไฟล์ต้นฉบับ`,
      );
    }
  }
  const silenceCount = Object.values(signals).reduce((s, x) => s + (x?.silences.length ?? 0), 0);
  step(
    "signals",
    "done",
    audioProblemNames.length
      ? `เตือน: พบปัญหาเสียงในไฟล์ต้นฉบับ (${audioProblemNames.length} ไฟล์) ข้ามการตัดเงียบอัตโนมัติ`
      : `เจอช่วงเงียบ ${silenceCount} ช่วง ใน ${assets.length} ไฟล์`,
  );
  abortCheck();

  // 0.5 — style reference (the creator's own edited clip)
  let style: StyleDNA | null = followUp ? (memory!.style ?? null) : null;
  if (opts.reference?.kind === "saved") {
    style = opts.reference.dna;
    step("style", "done", `ใช้สไตล์ "${opts.reference.name}" ที่บันทึกไว้`);
  } else if (opts.reference?.kind === "file") {
    if (mode === "local") {
      step("style", "skipped", "อ่านสไตล์จากคลิปตัวอย่างต้องเชื่อมต่อ AI");
      warnings.push("ยังอ่านสไตล์จากคลิปตัวอย่างไม่ได้ เพราะไม่ได้เชื่อมต่อ AI ระบบตัดตามค่าเริ่มต้นแทน");
    } else {
      step("style", "running", "อัปโหลดคลิปตัวอย่าง แล้วให้ AI ดูวิธีตัดของคุณ");
      try {
        style = await readStyleReference(opts.reference.file, opts.reference.duration, { note: userPrompt || undefined, tier, signal });
        opts.onStyle?.(style);
        step("style", "done", style.summary);
      } catch (e) {
        if (stopsRun(e)) throw e;
        step("style", "error", "อ่านสไตล์ไม่สำเร็จ ตัดตามคำสั่งแทน");
        warnings.push(`อ่านสไตล์จากคลิปตัวอย่างไม่สำเร็จ: ${(e as Error).message}`);
      }
    }
  }
  abortCheck();
  /** what the brief/plan stages read when the user gave only a reference */
  const effectivePrompt =
    userPrompt || (style ? `ตัดคลิปนี้ให้เหมือนสไตล์คลิปตัวอย่างของฉัน: ${style.summary}` : "ตัดคลิปให้กระชับ ใส่ซับ พร้อมลง TikTok");
  const styleReference = style ?? undefined;

  /** everything the user typed about this cut, for the few wishes the compiler itself has to respect */
  let typed = userPrompt;

  let brief: CreativeBrief;
  let understanding: VideoUnderstanding | null = null;
  let preferences: UserPreferences | null = followUp ? (memory!.preferences ?? null) : null;
  let script: EditScript;
  const fallbacks: StepId[] = [];
  const fallbackReasons: string[] = [];
  /** Gemini failed for a stage: keep going with the local planner instead of leaving the user with nothing */
  const degrade = (id: StepId, e: unknown, what: string) => {
    if (stopsRun(e)) throw e;
    fallbacks.push(id);
    fallbackReasons.push(`${what}: ${(e as Error).message}`);
  };

  if (mode === "local") {
    step("refine", "running");
    brief = localBrief(effectivePrompt);
    step("refine", "done", `สไตล์ ${brief.stylePreset}, ${brief.platform} ${brief.aspectRatio}`);
    step("analyze", "skipped", "โหมดจำลองไม่ได้ดูภาพ ใช้ช่วงเงียบจากการฟังเสียงแทน");
    step("clarify", "skipped", "โหมดจำลองข้ามขั้นถามคำถาม");
    step("plan", "running");
    script = localPlan(brief, ensureOnMain(project, assets), signals);
    step("plan", "done", script.summary);
    step("review", "skipped", "ตรวจด้วยกฎของระบบ (validator)");
  } else {
    // 1 — LLM1 refine
    step("refine", "running");
    const ctx = {
      ...projectContext(project, assets),
      previousBrief: followUp ? memory!.brief : undefined,
    };
    try {
      brief = (await post<{ brief: CreativeBrief }>("refine", { prompt: effectivePrompt, context: ctx, styleReference, tier }, signal)).brief;
      step("refine", "done", `สไตล์ ${brief.stylePreset}, ${brief.platform} ${brief.aspectRatio}, ${brief.audience}`);
    } catch (e) {
      degrade("refine", e, "AI อ่านคำขอไม่สำเร็จ");
      brief = followUp ? memory!.brief : localBrief(effectivePrompt);
      brief = { ...brief, refinedPrompt: brief.refinedPrompt.replace("(โหมดจำลอง)", "(ระบบสำรอง)") };
      step("refine", "done", `ระบบสำรอง, สไตล์ ${brief.stylePreset}, ${brief.platform} ${brief.aspectRatio}`);
    }
    abortCheck();

    // 1.5 — LLM1.5 analyze in chunks (reuse for follow-ups on the same footage)
    if (followUp && memory!.understanding) {
      understanding = memory!.understanding;
      step("analyze", "done", "ใช้ผลวิเคราะห์เดิม (ฟุตเทจเดิม)");
    } else {
      const jobs = assets.flatMap((a) => chunkWindows(a.duration).map((win) => ({ a, win })));
      let done = 0;
      step("analyze", "running", `อัปโหลด ${assets.length} ไฟล์ไปให้ Gemini`, {
        done: 0,
        total: jobs.length,
      });
      const files = new Map<string, GemFile>();
      try {
        await Promise.all(assets.map(async (a) => files.set(a.id, await uploadAsset(a, signal))));
      } catch (e) {
        degrade("analyze", e, "อัปโหลดคลิปให้ Gemini ไม่สำเร็จ");
      }
      abortCheck();
      if (!fallbacks.includes("analyze")) {
        step("analyze", "running", `แบ่ง ${jobs.length} ช่วง วิเคราะห์พร้อมกัน`, {
          done: 0,
          total: jobs.length,
        });
        const results = await pool(jobs, 4, async ({ a, win }) => {
          const sil = (signals[a.id]?.silences ?? []).filter((s) => s.end > win.start && s.start < win.end);
          try {
            const r = await post<{ analysis: ChunkAnalysis }>(
              "analyze",
              {
                file: {
                  uri: files.get(a.id)!.uri,
                  mimeType: files.get(a.id)!.mimeType,
                },
                assetName: a.name,
                start: win.start,
                end: win.end,
                duration: a.duration,
                silences: compact(sil),
                brief,
                fps: a.duration <= 150 ? 1.5 : 1,
                tier,
              },
              signal,
            );
            return { a, win, analysis: r.analysis };
          } catch (e) {
            if (stopsRun(e)) throw e;
            warnings.push(`วิเคราะห์ ${a.name} ช่วง ${win.start.toFixed(0)}–${win.end.toFixed(0)}s ไม่สำเร็จ: ${(e as Error).message}`);
            return { a, win, analysis: null };
          } finally {
            step("analyze", "running", `วิเคราะห์แล้ว ${++done}/${jobs.length} ช่วง`, { done, total: jobs.length });
          }
        });
        understanding = assets.map((a): AssetUnderstanding =>
          mergeChunks(
            {
              assetId: a.id,
              assetName: a.name,
              duration: a.duration,
              signalSilences: signals[a.id]?.silences ?? [],
            },
            results.filter((r) => r.a.id === a.id).map((r) => ({ win: r.win, analysis: r.analysis })),
          ),
        );
        if (results.every((r) => !r.analysis)) {
          understanding = null;
          fallbacks.push("analyze");
          // per-chunk failures are technical — keep one as the reason instead of listing them all as warnings
          const chunkErrors = warnings.filter((w) => w.startsWith("วิเคราะห์ "));
          warnings.splice(0, warnings.length, ...warnings.filter((w) => !w.startsWith("วิเคราะห์ ")));
          fallbackReasons.push(`วิเคราะห์วิดีโอไม่สำเร็จทุกช่วง (${chunkErrors[0] ?? "ไม่ทราบสาเหตุ"})`);
        } else {
          const lines = understanding.reduce((s, u) => s + u.transcript.length, 0);
          step("analyze", "done", `${jobs.length} ช่วง, ถอดเสียง ${lines} ประโยค, ไฮไลต์ ${understanding.reduce((s, u) => s + u.highlights.length, 0)} จุด`);
        }
      }
      if (fallbacks.includes("analyze")) step("analyze", "skipped", "Gemini ไม่ว่าง — ใช้การฟังเสียง/ช่วงเงียบแทนการดูภาพ");
    }
    abortCheck();

    // Wait for attached pictures & secondary overlay clips BEFORE clarify so the AI can ask how & when to place them!
    await Promise.all([picturesRead(), overlaysRead()]);
    abortCheck();
    const plannedPictures = forPlanner(ownPictures, pictureNotes);
    const userPictures = plannedPictures.length ? plannedPictures : undefined;
    const plannedOverlays = forPlannerOverlays(ownOverlays, overlayNotes);
    const userOverlays = plannedOverlays.length ? plannedOverlays : undefined;

    // 1.8 — LLM2 Assess ↔ LLM_tool Interactive Clarification (before final planning)
    let u = compact(understanding);
    // product names get burned into the video: the creator checks what the reader heard and saw
    const toConfirm = productsToConfirm(understanding);
    let productsAsked = false;
    const takeProducts = (fixed?: ConfirmProduct[]) => {
      productsAsked = true;
      if (!fixed?.length) return;
      understanding = applyProductFixes(understanding, fixed);
      u = compact(understanding);
    };
    const hasUnpromptedMedia =
      !!userPictures?.some((p) => !p.userPrompt?.trim()) || !!userOverlays?.some((o) => !o.userPrompt?.trim());
    if (style && !userPrompt && !hasUnpromptedMedia && !followUp) {
      // only a reference clip with no prompt and no ambiguous attached media: its style answers what the Q&A would ask
      preferences = styleToPreferences(style);
      step("clarify", "skipped", "ใช้สไตล์จากคลิปตัวอย่างแทนการถามคำถาม");
    } else if (understanding && opts.askUser && !opts.skipClarify && !followUp) {
      step("clarify", "running", "AI กำลังคิดคำถามสั้นๆ ให้ตรงใจคุณ…");
      try {
        const cl = await post<{ assessment: PlannerAssessment; clarify: ClarifyPayload }>(
          "clarify",
          {
            prompt: effectivePrompt,
            brief,
            understanding: u,
            styleReference,
            askIllustrations: false,
            userPictures,
            userOverlays,
            tier,
          },
          signal,
        );
        abortCheck();
        if (cl.clarify.questions?.length) {
          step("clarify", "running", `รอคุณเลือก ${cl.clarify.questions.length} ข้อ (กดเลือกหรือพิมพ์คำตอบเองได้)`);
          const ans = await opts.askUser({
            clarify: cl.clarify,
            videoSummary: cl.assessment?.videoInsightSummary || understanding.map((x) => x.summary).join(" "),
            products: toConfirm.length ? toConfirm : undefined,
          });
          abortCheck();
          takeProducts(ans.products);
          typed = [typed, ...Object.values(ans.customAnswers ?? {}), ans.extraNote ?? ""].join("\n");
          step("clarify", "running", "กำลังสรุปความต้องการส่งให้ทีมวางแผนตัดต่อ…");
          try {
            const syn = await post<{ preferences: UserPreferences }>(
              "synthesize",
              {
                prompt: effectivePrompt,
                clarify: cl.clarify,
                answers: ans.answers,
                customAnswers: ans.customAnswers,
                extraNote: ans.extraNote,
                videoSummary: cl.assessment?.videoInsightSummary,
                userPictures,
                userOverlays,
                tier,
              },
              signal,
            );
            preferences = { ...syn.preferences, illustrations: undefined };
            step("clarify", "done", preferences.summaryForUser);
          } catch (e) {
            if (stopsRun(e)) throw e;
            // deterministic fallback if synthesize fails: summarize chosen slider values, option labels & custom answers directly
            let sfxPct = brief.audio.sfxDensity === "high" ? 70 : brief.audio.sfxDensity === "low" ? 20 : brief.audio.sfxDensity === "none" ? 0 : 45;
            let pacingPct = brief.pacing.cutAggressiveness === "low" ? 25 : brief.pacing.cutAggressiveness === "high" ? 75 : 50;
            const picked = cl.clarify.questions
              .map((q) => {
                const raw = ans.answers[q.id];
                const customText = ans.customAnswers?.[q.id]?.trim();
                if (q.inputType === "slider" && typeof raw === "number" && q.slider) {
                  if (q.topic === "sfx") sfxPct = raw;
                  if (q.topic === "pacing") pacingPct = raw;
                  const zone = q.slider.zones.find((z) => raw >= z.min && raw <= z.max);
                  return `${q.topic}: ${raw}${q.slider.unit}${zone ? ` (${zone.label})` : ""}`;
                }
                const ids = Array.isArray(raw) ? raw : [];
                if (ids[0] === "__custom__" && customText) return `${q.topic} (ผู้ใช้กำหนดเอง): ${customText}`;
                const labels = (q.options ?? []).filter((o) => ids.includes(o.id)).map((o) => o.label);
                if (customText) labels.push(`เพิ่มเติม: ${customText}`);
                return labels.length ? `${q.topic}: ${labels.join(", ")}` : "";
              })
              .filter(Boolean);
            const sfxStyle: UserPreferences["sfxStyle"] =
              sfxPct <= 0 ? "none" : sfxPct <= 25 ? "subtle-smooth" : sfxPct <= 55 ? "balanced-kol" : sfxPct <= 80 ? "fun-energetic" : "extreme-viral";
            const textSfxSync: UserPreferences["textSfxSync"] =
              sfxPct <= 0 ? "none" : sfxPct <= 25 ? "key-headers" : sfxPct <= 60 ? "important-texts" : "almost-all-texts";
            const pacingStyle: UserPreferences["pacingStyle"] = pacingPct <= 30 ? "natural" : pacingPct <= 70 ? "tight-kol" : "ultra-fast";
            preferences = {
              summaryForUser: picked.join(", ") || "ใช้ค่าแนะนำ",
              summaryForPlanner: `${picked.join(" | ")}${ans.extraNote ? ` | เพิ่มเติม: ${ans.extraNote}` : ""}`,
              captionMode: brief.captions.mode,
              textArchetype: brief.stylePreset === "beauty-glam" || brief.stylePreset === "lemon8-minimal" ? "editorial-clean" : "kol-pro",
              textEnergy: brief.stylePreset === "beauty-glam" || brief.stylePreset === "lemon8-minimal" ? "minimal-clean" : "balanced-kol",
              sfxIntensityPct: sfxPct,
              sfxStyle,
              textSfxSync,
              musicMode: brief.audio.music === "none" ? "none" : "subtle-bed",
              pacingTightnessPct: pacingPct,
              pacingStyle,
              keepFunnyMoments: true,
              directives: picked,
            };
            step("clarify", "done", preferences.summaryForUser);
          }
        } else {
          if (style) preferences = styleToPreferences(style, userPrompt);
          step("clarify", "skipped", style ? "ข้อมูลครบแล้ว ใช้สไตล์จากคลิปตัวอย่าง" : "ข้อมูลครบแล้ว เริ่มวางแผนเลย");
        }
      } catch (e) {
        if (stopsRun(e)) throw e;
        if (style) preferences = styleToPreferences(style, userPrompt);
        step("clarify", "skipped", style ? "ใช้สไตล์จากคลิปตัวอย่าง" : "ข้ามขั้นถามคำถาม ใช้ค่าแนะนำจาก AI");
      }
    } else {
      if (style && !preferences) preferences = styleToPreferences(style, userPrompt);
      step("clarify", "skipped", followUp && preferences ? "ใช้ความต้องการเดิมที่คุณเลือกไว้" : "ใช้ค่าเริ่มต้นจากคำสั่ง");
    }
    abortCheck();
    // the questions were skipped, but the product names still need a look before they go on screen
    if (!productsAsked && toConfirm.length && understanding && opts.askUser && !opts.skipClarify && !followUp) {
      step("clarify", "running", `รอคุณตรวจชื่อสินค้า ${toConfirm.length} ชิ้น`);
      const ans = await opts.askUser({ clarify: { intro: "", questions: [] }, videoSummary: "", products: toConfirm });
      abortCheck();
      takeProducts(ans.products);
      step("clarify", "done", "ยืนยันชื่อสินค้าแล้ว");
    }

    // 2 — LLM2 plan (no understanding → nothing for Gemini to plan from; the local planner uses silences)
    step("plan", "running");
    let draft: EditScript | null = null;
    if (understanding) {
      try {
        draft = (
          await post<{ script: EditScript }>(
            "plan",
            {
              brief,
              understanding: u,
              project: projectContext(project, assets),
              preferences: preferences ?? undefined,
              request: followUp ? prompt : undefined,
              styleReference,
              userPictures,
              userOverlays,
              tier,
            },
            signal,
          )
        ).script;
        step("plan", "done", `${draft.segments?.length ?? 0} ช่วงที่เก็บ, ${draft.ops?.length ?? 0} คำสั่งเครื่องมือ`);
      } catch (e) {
        degrade("plan", e, "AI วางแผนไม่สำเร็จ");
      }
    }
    if (!draft) {
      if (!fallbacks.includes("plan")) fallbacks.push("plan");
      const lp = localPlan(brief, ensureOnMain(project, assets), signals);
      // same planner as the no-key mode, but here it is a stand-in for a busy/failed Gemini stage
      script = { ...lp, summary: lp.summary.replace("(โหมดจำลอง) ", ""), review: { issues: [], fixes: [], warnings: [] } };
      step("plan", "done", `ระบบสำรอง, ${script.summary}`);
    }
    abortCheck();

    // 3 — LLM3 review (+ one repair round driven by the deterministic validator)
    step("review", "running");
    // Always run deterministic checkPlan so review gets concrete findings (over-cutting, sparse/AI-slop text, duplicate titles, missing user media)
    const draftCheck = draft
      ? checkPlan(draft, {
          understanding,
          preferences,
          brief,
          errors: validateScript(draft, ensureOnMain(project, assets)).errors,
          pictureIds: userPictures?.map((x) => x.id),
          promptedPictureIds: userPictures?.filter((x) => !!x.userPrompt?.trim()).map((x) => x.id),
          overlayIds: userOverlays?.map((x) => x.id),
          promptedOverlayIds: userOverlays?.filter((x) => !!x.userPrompt?.trim()).map((x) => x.id),
        })
      : null;
    const reviewPolicy = status.reviewByTier?.[tier] ?? status.review ?? (tier === "balanced" ? "auto" : "always");
    const autoReview = reviewPolicy === "auto";
    let reviewed = false;
    if (draft && autoReview && draftCheck && !draftCheck.findings.length) {
      script = { ...draft, review: { issues: [], fixes: [], warnings: draftCheck.warnings } };
    } else if (draft) {
      try {
        script = (
          await post<{ script: EditScript }>(
            "review",
            {
              brief,
              understanding: u,
              script: draft,
              preferences: preferences ?? undefined,
              errors: draftCheck?.findings.length ? draftCheck.findings : undefined,
              styleReference,
              userPictures,
              userOverlays,
              tier,
            },
            signal,
          )
        ).script;
        reviewed = true;
      } catch (e) {
        degrade("review", e, "AI ตรวจงานไม่สำเร็จ");
        script = draft;
      }
    } else script = script!;
    let v = validateScript(script, ensureOnMain(project, assets));
    if (v.errors.length && draft && !fallbacks.includes("review")) {
      step("review", "running", `แก้ ${v.errors.length} จุดที่ระบบรันไม่ได้`);
      try {
        const fixed = (
          await post<{ script: EditScript }>(
            "review",
            {
              brief,
              understanding: u,
              script: v.script,
              preferences: preferences ?? undefined,
              errors: v.errors,
              styleReference,
              userPictures,
              userOverlays,
              tier,
            },
            signal,
          )
        ).script;
        const v2 = validateScript(fixed, ensureOnMain(project, assets));
        if (v2.script.segments.length) v = v2;
      } catch (e) {
        if (stopsRun(e)) throw e;
      }
    }
    script = v.script;
    warnings.push(...(script.review?.warnings ?? []));
    step(
      "review",
      "done",
      fallbacks.includes("review") || !draft || !reviewed
        ? "ตรวจด้วยกฎของระบบ (validator)"
        : `${script.review?.fixes?.length ?? 0} จุดที่แก้, ${v.errors.length} ข้อผิดพลาดที่ข้ามไป`,
    );
  }
  abortCheck();

  // 3.4 — the user's own pictures & secondary overlay videos: each one placed cleanly, or explained
  if (ownPictures.length) {
    await picturesRead();
    script = settleUserPictures(script, ownPictures.map((a) => ({ id: a.id, name: a.name, info: pictureNotes.get(a.id) ?? a.picture })), understanding).script;
  }
  if (ownOverlays.length) {
    await overlaysRead();
    script = settleUserOverlays(script, ownOverlays.map((a) => ({ id: a.id, name: a.name, duration: a.duration, info: overlayNotes.get(a.id) ?? a.overlay })), understanding).script;
  }

  // 3.5 — strip any stray non-user image ops (users now generate/pick images via the standalone AI Image Studio and attach them explicitly)
  if (script.ops.some((o) => o.tool === "image" && !o.pictureId)) {
    script = { ...script, ops: script.ops.filter((o) => o.tool !== "image" || !!o.pictureId) };
  }
  abortCheck();

  // 4 — validate + compile + commit (one undo step)
  step("apply", "running");
  const current = ensureOnMain(useEditor.getState().project, assets);
  // what was read from each picture / overlay stays on its asset: the next plan reads nothing again
  const onMain =
    pictureNotes.size || overlayNotes.size
      ? {
          ...current,
          assets: current.assets.map((a) => ({
            ...a,
            ...(pictureNotes.has(a.id) && !a.picture ? { picture: pictureNotes.get(a.id) } : {}),
            ...(overlayNotes.has(a.id) && !a.overlay ? { overlay: overlayNotes.get(a.id) } : {}),
          })),
        }
      : current;
  const base = onMain;
  const v = validateScript(script, base);
  if (!v.script.segments.length) throw new Error("แผนตัดต่อไม่มีช่วงวิดีโอที่ใช้ได้: " + v.errors.join(", "));
  const holdCards = holdWish(typed) ?? ((followUp && memory?.holdCards) || false);
  const out = compileScript(base, v.script, understanding, style, {
    platform: brief.platform,
    surface: surfaceFor(brief),
    holdCards,
  });
  warnings.push(...v.warnings, ...out.warnings);
  useEditor.getState().commit(() => out.project, { select: [] });
  useEditor.getState().setTime(0);
  step("apply", "done", `${out.stats.originalDuration.toFixed(1)}s → ${out.stats.finalDuration.toFixed(1)}s`);

  // don't cache a degraded run as "the" analysis — the next request should try Gemini again
  if (!fallbacks.includes("analyze")) saveMemory({ key, brief, understanding, preferences, style, tier, holdCards });
  if (mode === "gemini") rememberEdit(preferences, userPrompt || v.script.summary);
  return {
    mode,
    fallbacks,
    fallbackReasons,
    prompt,
    brief,
    preferences,
    style,
    understanding,
    script: v.script,
    stats: out.stats,
    warnings,
    credits: out.project.clips.flatMap((c) => {
      if (c.type !== "image") return [];
      const cr = out.project.assets.find((a) => a.id === c.assetId)?.credit;
      return cr ? [cr] : [];
    }).filter((c, i, a) => a.findIndex((x) => x.title === c.title && x.creator === c.creator) === i),
  };
}

/* ---------------- chat router: targeted patch vs full re-edit ---------------- */
export type AIRunResult =
  | ({ kind: "edit" } & PipelineResult)
  | {
      kind: "patch";
      mode: "gemini";
      reply: string;
      applied: number;
      warnings: string[];
    };

/**
 * Entry point for every chat message.
 *  - no AI edit yet → full pipeline
 *  - AI edit exists → ask the revise model; it either patches the timeline in place
 *    (fast, touches only what the user named) or asks for a re-plan (reuses the analysis).
 */
export async function runAIRequest(
  prompt: string,
  opts: {
    onStep: (s: StepState) => void;
    signal?: AbortSignal;
    selection?: string[];
    playhead?: number;
    /** skip the patch router and redo the whole edit (e.g. retry after a Gemini fallback) */
    full?: boolean;
    askUser?: (req: ClarifyRequest) => Promise<ClarifyResponse>;
    skipClarify?: boolean;
    tier?: AITier;
    reference?: StyleReference;
    onStyle?: (dna: StyleDNA) => void;
  },
): Promise<AIRunResult> {
  const { onStep, signal } = opts;
  const tier: AITier = opts.tier ?? loadMemory()?.tier ?? DEFAULT_AI_TIER;
  const step = (id: StepId, status: StepStatus, detail?: string) => onStep({ id, label: STEP_LABELS[id], status, detail });
  const p = useEditor.getState().project;
  const hasEdit = p.clips.some((c) => c.aiNote);
  const status = await aiStatus();
  if (opts.full || opts.reference || !hasEdit || !status.configured) return { kind: "edit", ...(await runAIEdit(prompt, { ...opts, tier })) };

  step("revise", "running");
  rememberRequest(prompt);
  const timeline = timelineContext(p, {
    selection: opts.selection ?? [],
    playhead: opts.playhead ?? 0,
  });
  const r = await post<{ result: ReviseResult }>("revise", { request: prompt, timeline, brief: loadMemory()?.brief, tier }, signal);
  if (r.result.action === "replan" || !r.result.patches?.length) {
    step("revise", "done", r.result.reply || "ต้องวางแผนตัดใหม่ทั้งคลิป");
    return { kind: "edit", ...(await runAIEdit(prompt, { ...opts, tier })) };
  }
  step("revise", "done", `${r.result.patches.length} จุดที่ต้องแก้`);
  step("apply", "running");
  const out = applyPatches(useEditor.getState().project, r.result.patches);
  if (out.applied > 0) useEditor.getState().commit(() => out.project);
  step("apply", out.applied ? "done" : "error", out.applied ? `แก้แล้ว ${out.applied} ชิ้น` : "ไม่มีอะไรถูกแก้");
  return {
    kind: "patch",
    mode: "gemini",
    reply: r.result.reply,
    applied: out.applied,
    warnings: out.warnings,
  };
}
