"use client";

/**
 * Hand-off from the home desk to /studio (or /editor). Files can't travel in a URL, so the
 * desk parks them here and the next page picks them up on mount (same tab, client navigation).
 */
import { create } from "zustand";
import { DEFAULT_AI_TIER, type AITier, type ImageProvider, type StylePreset } from "@/lib/ai/contracts";

export type DeskMode = "reference" | "brief";
export type Platform = "tiktok" | "lemon8";

export interface DeskOptions {
  platform: Platform;
  /** target length in seconds, 0 = let Edity decide */
  length: number;
  /** AI quality tier: "pro" (default, highest polish) or "balanced" (faster, lighter on credits) */
  tier: AITier;
  /** brief mode: the look picked from the chips, null = let Edity decide */
  vibe: StylePreset | null;
  /** illustrations: search free-to-use pictures always; AI-made pictures only when switched on */
  aiImages: boolean;
  imageProvider: ImageProvider;
}

export const DEFAULT_OPTIONS: DeskOptions = { platform: "tiktok", length: 0, tier: DEFAULT_AI_TIER, vibe: null, aiImages: false, imageProvider: "gemini" };

export interface Intake extends DeskOptions {
  mode: DeskMode;
  reference: File | null;
  /** a style the signed-in user saved earlier, used instead of a reference file */
  savedStyleId?: string | null;
  footage: File[];
  /** the user's own pictures for Edity to place in the clip (optional, costs extra credits to read) */
  pictures?: File[];
  /** optional placement/usage prompt per picture (parallel index to `pictures`, persisted through IndexedDB park) */
  picturePrompts?: string[];
  /** secondary overlay video clips / B-roll / PiP for Edity to place (optional, costs extra credits to analyze) */
  overlays?: File[];
  /** optional placement/usage prompt per overlay clip (parallel index to `overlays`) */
  overlayPrompts?: string[];
  brief: string;
  /** "edit it myself": open the footage in the editor instead of the AI studio */
  manual?: boolean;
}

export interface StagedPicture {
  file: File;
  prompt?: string;
}

interface IntakeState {
  pending: Intake | null;
  /** pictures sent from the standalone /images page to pre-populate the Studio composer */
  stagedPictures: StagedPicture[];
  /** clips chosen on the home page: they wait on the /studio form, nothing starts yet */
  desk: { mode: DeskMode; footage: File[] } | null;
  prepare: (d: { mode: DeskMode; footage?: File[] }) => void;
  park: (i: Intake) => void;
  take: () => Intake | null;
  stagePictures: (pics: StagedPicture[]) => void;
  takeStagedPictures: () => StagedPicture[];
}

export const useIntake = create<IntakeState>((set, get) => ({
  pending: null,
  stagedPictures: [],
  desk: null,
  prepare: ({ mode, footage = [] }) => set({ desk: { mode, footage } }),
  park: (pending) => set({ pending }),
  take: () => {
    const p = get().pending;
    set({ pending: null });
    return p;
  },
  stagePictures: (stagedPictures) => set({ stagedPictures }),
  takeStagedPictures: () => {
    const pics = get().stagedPictures;
    set({ stagedPictures: [] });
    return pics;
  },
}));

/** "edit it myself": hand the chosen clips (if any) to the editor */
export function openEditorWith(i: Intake, router: { push: (href: string) => void }) {
  if (i.footage.length) useIntake.getState().park({ ...i, manual: true });
  router.push("/editor");
}

export const isPicture = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

/* ---------------- the user's own pictures, for Edity to place ---------------- */

/** what the composer takes: the formats every browser can open and the picture reader accepts */
export const PICTURE_ACCEPT = "image/jpeg,image/png,image/webp";
export const isPlaceablePicture = (f: File) => /^image\/(jpeg|png|webp)$/.test(f.type) || (!f.type && /\.(jpe?g|png|webp)$/i.test(f.name));
/** long side a picture is scaled down to in the browser, before anything is uploaded */
export const PICTURE_SIDE = 1600;

const handed = new WeakSet<Blob>();
const handedOverlaySet = new WeakSet<Blob>();
const assetPrompts = new WeakMap<Blob, string>();
/**
 * Marks pictures as given to Edity to place in this clip. Only these are read by the picture
 * reader (which costs credits); a picture dropped into the editor on its own never is.
 */
export const handOver = (files: File[]) => files.forEach((f) => handed.add(f));
export const handedOver = (b: Blob | null | undefined) => !!b && handed.has(b);

/** Marks secondary overlay video clips as given to Edity to analyze and place (PiP / cutaway / split). */
export const handOverOverlays = (files: File[]) => files.forEach((f) => handedOverlaySet.add(f));
export const handedOverlay = (b: Blob | null | undefined) => !!b && handedOverlaySet.has(b);

/** Stores/reads the optional placement prompt attached to an uploaded picture or secondary overlay video. */
export const setAssetPrompt = (b: Blob, prompt?: string) => {
  const clean = prompt?.trim();
  if (clean) assetPrompts.set(b, clean.slice(0, 300));
  else assetPrompts.delete(b);
};
export const getAssetPrompt = (b: Blob | null | undefined): string | undefined => (b ? assetPrompts.get(b) : undefined);

/**
 * Scales a picture down to PICTURE_SIDE on its long side. A picture that is already small
 * enough is returned as it is. Throws when the browser cannot open the file.
 */
export async function shrinkPicture(file: File): Promise<File> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error(`เปิดรูป ${file.name} ไม่ได้ ลองใช้ไฟล์ JPG, PNG หรือ WebP`);
  const long = Math.max(bmp.width, bmp.height);
  if (long <= PICTURE_SIDE && file.size <= 3_000_000) {
    bmp.close();
    return file;
  }
  const k = Math.min(1, PICTURE_SIDE / long);
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(bmp.width * k));
  cv.height = Math.max(1, Math.round(bmp.height * k));
  cv.getContext("2d")?.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  // WebP keeps a cut-out's transparency; a browser that cannot write WebP answers with PNG, which keeps it too
  const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, "image/webp", 0.9));
  if (!blob) return file;
  const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${ext}`, { type: blob.type, lastModified: file.lastModified });
}
export const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
