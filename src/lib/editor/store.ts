"use client";

import { create } from "zustand";
import type { Clip, Project } from "./types";
import { createProject, projectDuration } from "./ops";

const HISTORY_LIMIT = 120;

export type RightTab = "ai" | "inspector";

export interface AssetSignals {
  /** silent intervals in SOURCE seconds */
  silences: { start: number; end: number }[];
  /** normalized peaks, `peaksPerSecond` values per second */
  peaks: number[];
  peaksPerSecond: number;
  /** speech-ish loudness (dBFS) median of non-silent windows */
  loudnessDb: number;
  noiseFloorDb: number;
  /** max sample peak (dBFS) */
  peakDb?: number;
  /** set when the source file itself appears silent or abnormally quiet */
  audioIssue?: "no-audio" | "too-quiet";
}

interface EditorState {
  project: Project;
  past: Project[];
  future: Project[];
  /** snapshot taken at the start of a drag gesture */
  gestureBase: Project | null;

  selection: string[];
  currentTime: number;
  playing: boolean;
  pxPerSec: number;
  snapping: boolean;
  rightTab: RightTab;
  signals: Record<string, AssetSignals | "pending">;
  exportOpen: boolean;

  /** apply a change as one undoable step */
  commit: (fn: (p: Project) => Project, opts?: { select?: string[] }) => void;
  /** live update during a gesture (not recorded until endGesture) */
  beginGesture: () => void;
  live: (fn: (p: Project) => Project) => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  replaceProject: (p: Project) => void;

  select: (ids: string[], additive?: boolean) => void;
  setTime: (t: number) => void;
  setPlaying: (v: boolean) => void;
  setPxPerSec: (v: number) => void;
  setSnapping: (v: boolean) => void;
  setRightTab: (t: RightTab) => void;
  setSignals: (assetId: string, s: AssetSignals | "pending") => void;
  setExportOpen: (v: boolean) => void;
}

export const useEditor = create<EditorState>((set, get) => ({
  project: createProject("โปรเจกต์ใหม่", true),
  past: [],
  future: [],
  gestureBase: null,
  selection: [],
  currentTime: 0,
  playing: false,
  pxPerSec: 60,
  snapping: true,
  rightTab: "ai",
  signals: {},
  exportOpen: false,

  commit: (fn, opts) => {
    const prev = get().project;
    const next = fn(prev);
    if (next === prev) return;
    set((s) => ({
      project: next,
      past: [...s.past, prev].slice(-HISTORY_LIMIT),
      future: [],
      selection: opts?.select ?? s.selection.filter((id) => next.clips.some((c) => c.id === id)),
    }));
  },
  beginGesture: () => set((s) => ({ gestureBase: s.project })),
  live: (fn) => set((s) => ({ project: fn(s.project) })),
  endGesture: () =>
    set((s) => {
      if (!s.gestureBase || s.gestureBase === s.project) return { gestureBase: null };
      return { gestureBase: null, past: [...s.past, s.gestureBase].slice(-HISTORY_LIMIT), future: [] };
    }),
  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return {};
      return { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], selection: [] };
    }),
  redo: () =>
    set((s) => {
      const next = s.future[0];
      if (!next) return {};
      return { project: next, future: s.future.slice(1), past: [...s.past, s.project], selection: [] };
    }),
  replaceProject: (p) => set({ project: p, past: [], future: [], selection: [], currentTime: 0 }),

  select: (ids, additive) =>
    set((s) => {
      const selection = additive ? [...new Set([...s.selection, ...ids])] : ids;
      return { selection, rightTab: selection.length ? "inspector" : s.rightTab };
    }),
  setTime: (t) => set((s) => ({ currentTime: Math.max(0, Math.min(t, Math.max(projectDuration(s.project), 0))) })),
  setPlaying: (v) => set({ playing: v }),
  setPxPerSec: (v) => set({ pxPerSec: Math.max(8, Math.min(400, v)) }),
  setSnapping: (v) => set({ snapping: v }),
  setRightTab: (t) => set({ rightTab: t }),
  setSignals: (assetId, sig) => set((s) => ({ signals: { ...s.signals, [assetId]: sig } })),
  setExportOpen: (v) => set({ exportOpen: v }),
}));

export const selectedClips = (s: { project: Project; selection: string[] }): Clip[] =>
  s.project.clips.filter((c) => s.selection.includes(c.id));
