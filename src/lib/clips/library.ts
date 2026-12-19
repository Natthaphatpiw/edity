"use client";

/**
 * The video library: saving finished clips, opening them again, and reading their files back.
 * A clip keeps its Edity project. The project's own footage never leaves the device it was cut
 * on, so on another device (or after clearing the browser) the finished clip opens instead.
 */
import { api } from "@/lib/api/client";
import { uploadVideo } from "@/lib/api/media";
import type { CreatorVideo } from "@/lib/api/types";
import { downloadFile } from "@/lib/api/download";
import { uploadFile, uploadStatus } from "@/lib/api/upload";
import { clearChat, wantHeld } from "@/lib/ai/chat-store";
import { keep as keepRun, projectOf, type RunView } from "@/lib/ai/held-runs";
import { resetAIMemory } from "@/lib/ai/pipeline-client";
import { importFile, missingPictures } from "@/lib/editor/media";
import { openHeldProject } from "@/lib/editor/cloud";
import { currentDraft, reviveProject, saveProject } from "@/lib/editor/persist";
import { adoptDraft, asOpened, heldTimeline } from "@/lib/editor/projects";
import { useEditor } from "@/lib/editor/store";
import type { Project } from "@/lib/editor/types";
import { singleClipProject, watermarked } from "./render";

/** the server keeps at most this much project text */
const MAX_PROJECT = 3_500_000;

/** the project as it is stored next to a clip: no object URLs, thumbnails or AI upload ids */
export function snapshotProject(p: Project): Record<string, unknown> | undefined {
  const assets = p.assets.map((a) => ({ ...a, thumbnail: undefined, gemini: undefined, url: a.source === "upload" ? "" : a.url }));
  const snap = { ...p, assets };
  return new TextEncoder().encode(JSON.stringify(snap)).byteLength <= MAX_PROJECT ? (snap as unknown as Record<string, unknown>) : undefined;
}

const isProject = (v: unknown): v is Project =>
  !!v && typeof v === "object" && Array.isArray((v as Project).assets) && Array.isArray((v as Project).clips) && Array.isArray((v as Project).tracks) && (v as Project).tracks.some((t) => t.kind === "video");

export interface SaveClip {
  blob: Blob;
  /** file name, with its extension */
  name: string;
  title: string;
  project?: Project;
  aspectRatio?: string;
  source?: CreatorVideo["source"];
  parentVideoId?: string;
  variantLabel?: string;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

export async function saveClip(o: SaveClip): Promise<CreatorVideo> {
  const projectJson = o.project && snapshotProject(o.project);
  if (o.project && !projectJson) throw new Error("โปรเจกต์ใหญ่เกิน 3.5 MB ลดจำนวนคลิปหรือแยกเป็นสองโปรเจกต์ก่อนบันทึก");
  const up = await uploadVideo(o.blob, o.name, o.onProgress, o.signal);
  const r = await api<{ video: CreatorVideo; projectSaved?: boolean }>("/v1/hub/videos", {
    body: {
      ...up,
      title: o.title.trim().slice(0, 100) || "คลิปจาก Edity",
      source: o.source ?? "edity",
      aspectRatio: o.aspectRatio ?? o.project?.aspectRatio,
      projectJson,
      parentVideoId: o.parentVideoId,
      variantLabel: o.variantLabel,
    },
  });
  if (projectJson && (r.projectSaved === false || !r.video.hasProject)) throw new Error("บันทึกวิดีโอแล้ว แต่ยังเก็บไทม์ไลน์ไม่ได้ โปรดเก็บร่างและไฟล์ต้นฉบับในเครื่องไว้");
  return r.video;
}

/** the finished file of a clip in the library. `onProgress`: 0 to 100, when the shelf knows how big the clip is */
export async function clipFile(v: Pick<CreatorVideo, "url" | "title"> & { bytes?: number }, signal?: AbortSignal, onProgress?: (pct: number) => void): Promise<File> {
  const blob = await downloadFile(v.url, { signal, onBytes: (n) => v.bytes && onProgress?.(Math.min(100, (n / v.bytes) * 100)) }).catch((e) => {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("โหลดไฟล์คลิปไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
  });
  const ext = blob.type === "video/webm" ? "webm" : blob.type === "video/quicktime" ? "mov" : "mp4";
  return new File([blob], `${v.title}.${ext}`, { type: blob.type || "video/mp4" });
}

/** the clip's project with every file it uses, or null when some of them are not on this device */
export async function clipProject(id: string): Promise<Project | null> {
  const { video } = await api<{ video: CreatorVideo }>(`/v1/hub/videos/${encodeURIComponent(id)}`);
  if (!isProject(video.projectJson)) return null;
  const r = await reviveProject(video.projectJson);
  return r.missing ? null : r.project;
}

/** puts a project in the editor as the one being worked on, and answers with it: an older version of one in the list opens beside it */
export async function openProject(from: Project): Promise<Project> {
  await adoptDraft();
  const p = await asOpened(from);
  if (!(await saveProject(p))) throw new Error("บันทึกร่างในเครื่องไม่ได้ ตรวจพื้นที่ว่างแล้วลองอีกครั้ง");
  resetAIMemory();
  clearChat();
  const ed = useEditor.getState();
  ed.setPlaying(false);
  ed.replaceProject(p);
  // drawn afterwards: the editor opens at once and the pictures appear in the media bin and on the timeline
  void missingPictures(p.assets).then((pics) => {
    if (!Object.keys(pics).length) return;
    useEditor.setState((s) => ({ project: { ...s.project, assets: s.project.assets.map((a) => (pics[a.id] ? { ...a, thumbnail: pics[a.id] } : a)) } }));
  });
  return p;
}

/** opens a request that was made in the editor where it was made; the editor goes on with it. The Studio's go on there */
export async function openHeld(v: RunView, router: { push: (href: string) => void }) {
  if (v.run.where === "studio") return router.push(`/studio?run=${encodeURIComponent(v.run.id)}`);
  const was = v.run.project;
  // the project may have been worked on since: it goes on as it is now, when it still has what the request is about
  const whole = (p?: Project) => p?.id === was.id && was.assets.every((a) => p.assets.some((b) => b.id === a.id));
  if (!whole(useEditor.getState().project)) {
    await adoptDraft();
    if (whole(await heldTimeline(currentDraft(), was.id))) await openHeldProject(was.id);
    else {
      const project = await projectOf(v.run);
      if (!project) throw new Error("ไฟล์ของคลิปนี้ไม่อยู่ในเบราว์เซอร์นี้แล้ว");
      const { id, name } = await openProject(project);
      // opened beside the one in the list: the request belongs to this version from now on
      if (id !== was.id) await keepRun({ ...v.run, project: { ...was, id, name } });
    }
  }
  wantHeld(v.run.id);
  router.push("/editor");
}

/**
 * Opens a library clip in the editor: its project when the footage is on this device, otherwise
 * the finished clip as one piece. Says which one it was.
 */
export async function editClip(v: CreatorVideo, o: { onMissing?: () => void; signal?: AbortSignal; onProgress?: (pct: number) => void } = {}): Promise<"project" | "clip" | "missing"> {
  const project = v.hasProject ? await clipProject(v.id) : null;
  o.signal?.throwIfAborted();
  if (project) {
    await openProject(project);
    return "project";
  }
  if (v.hasProject && o.onMissing) {
    o.onMissing();
    return "missing";
  }
  const file = await importFile(await clipFile(v, o.signal, o.onProgress));
  o.signal?.throwIfAborted();
  await openProject(singleClipProject(file, v.title));
  return "clip";
}

/** renders the copy a client sees (watermark in the picture) and uploads it; resolves to its address */
export async function uploadReviewCopy(file: File, o: { title: string; mark: string; onProgress?: (pct: number, step: "render" | "upload") => void; signal?: AbortSignal }): Promise<string> {
  const status = await uploadStatus();
  if (!status?.ready) throw new Error("ที่เก็บไฟล์ยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่");
  const r = await watermarked(file, o.mark, { onProgress: (p) => o.onProgress?.(p, "render"), signal: o.signal });
  return uploadFile(r.blob, {
    as: { kind: "preview" },
    name: `${o.title}.${r.ext}`,
    contentType: r.ext === "mp4" ? "video/mp4" : "video/webm",
    onProgress: (p) => o.onProgress?.(p, "upload"),
    signal: o.signal,
  });
}
