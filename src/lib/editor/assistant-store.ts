"use client";

/**
 * Where น้อง Edity (the editor helper) is: on screen or put away, where it stands, and the
 * state of its chat window. Kept apart from the project so none of this touches undo history.
 */
import { create } from "zustand";

const KEY = "edity.assistant.v1";

export interface Point {
  x: number;
  y: number;
}

interface Saved {
  hidden: boolean;
  /** where the creator left the helper (top-left, px); null = its usual corner */
  pos: Point | null;
  /** where the creator left the chat window (top-left, px); null = its usual place */
  win: Point | null;
  /** the chat window's larger size */
  big: boolean;
  /** the creator asked for no more tips */
  tipsOff: boolean;
}

const DEFAULTS: Saved = { hidden: false, pos: null, win: null, big: false, tipsOff: false };

const point = (v: unknown): Point | null => {
  const p = v as Point | null;
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
};

function load(): Saved {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
    return { hidden: raw.hidden === true, pos: point(raw.pos), win: point(raw.win), big: raw.big === true, tipsOff: raw.tipsOff === true };
  } catch {
    return DEFAULTS;
  }
}

function save(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private mode: the choice lasts for this visit only
  }
}

interface AssistantState extends Saved {
  /** chat window open */
  open: boolean;
  /** chat window folded down to its title bar */
  minimized: boolean;
  /** true once the saved choices have been read in the browser */
  ready: boolean;
  show: () => void;
  hide: () => void;
  setOpen: (open: boolean) => void;
  setMinimized: (minimized: boolean) => void;
  setBig: (big: boolean) => void;
  setPos: (pos: Point | null) => void;
  setWin: (win: Point | null) => void;
  setTipsOff: (off: boolean) => void;
  /** read the saved choices once the page is in the browser */
  hydrate: () => void;
}

export const useAssistant = create<AssistantState>((set, get) => {
  /** change what is remembered, and write it down */
  const keep = (patch: Partial<Saved>, also: Partial<AssistantState> = {}) => {
    set({ ...patch, ...also });
    // another editor tab may have saved since this one read: change only what changed here
    save({ ...load(), ...patch });
  };
  return {
    ...DEFAULTS,
    open: false,
    minimized: false,
    ready: false,
    show: () => keep({ hidden: false }),
    hide: () => keep({ hidden: true }, { open: false }),
    // opening the chat always brings the helper back with it
    setOpen: (open) => (open ? (get().hidden ? keep({ hidden: false }, { open, minimized: false }) : set({ open, minimized: false })) : set({ open })),
    setMinimized: (minimized) => set({ minimized }),
    setBig: (big) => keep({ big }, { minimized: false }),
    setPos: (pos) => keep({ pos }),
    setWin: (win) => keep({ win }),
    setTipsOff: (tipsOff) => keep({ tipsOff }),
    hydrate: () => set({ ...load(), ready: true }),
  };
});
