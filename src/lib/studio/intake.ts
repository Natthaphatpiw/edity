"use client";

/**
 * Hand-off from the home desk to /studio. Files can't travel in a URL, so the desk
 * parks them here and the studio picks them up on mount (same tab, client navigation).
 */
import { create } from "zustand";

export type DeskMode = "reference" | "brief";

export interface Intake {
  mode: DeskMode;
  reference: File | null;
  /** a style the signed-in user saved earlier, used instead of a reference file */
  savedStyleId?: string | null;
  footage: File[];
  brief: string;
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

export const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
