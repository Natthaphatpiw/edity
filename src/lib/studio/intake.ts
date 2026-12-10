"use client";

/**
 * Hand-off from the home desk to /studio (or /editor). Files can't travel in a URL, so the
 * desk parks them here and the next page picks them up on mount (same tab, client navigation).
 */
import { create } from "zustand";
import type { ImageProvider, StylePreset } from "@/lib/ai/contracts";

export type DeskMode = "reference" | "brief";
export type Platform = "tiktok" | "lemon8";

export interface DeskOptions {
  platform: Platform;
  /** target length in seconds, 0 = let Edity decide */
  length: number;
  /** brief mode: the look picked from the chips, null = let Edity decide */
  vibe: StylePreset | null;
  /** illustrations: search free-to-use pictures always; AI-made pictures only when switched on */
  aiImages: boolean;
  imageProvider: ImageProvider;
}

export const DEFAULT_OPTIONS: DeskOptions = { platform: "tiktok", length: 0, vibe: null, aiImages: false, imageProvider: "gemini" };

export interface Intake extends DeskOptions {
  mode: DeskMode;
  reference: File | null;
  /** a style the signed-in user saved earlier, used instead of a reference file */
  savedStyleId?: string | null;
  footage: File[];
  brief: string;
  /** "edit it myself": open the footage in the editor instead of the AI studio */
  manual?: boolean;
}

interface IntakeState {
  pending: Intake | null;
  park: (i: Intake) => void;
  take: () => Intake | null;
}

export const useIntake = create<IntakeState>((set, get) => ({
  pending: null,
  park: (pending) => set({ pending }),
  take: () => {
    const p = get().pending;
    set({ pending: null });
    return p;
  },
}));

/** "edit it myself": hand the chosen clips (if any) to the editor */
export function openEditorWith(i: Intake, router: { push: (href: string) => void }) {
  if (i.footage.length) useIntake.getState().park({ ...i, manual: true });
  router.push("/editor");
}

export const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
