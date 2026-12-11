"use client";

/**
 * Shared parts of the waiting-screen stories. A story is a small SVG scene (640×360) with
 * น้อง Edity in it and a frame(t) function that places everything for second t. frame is a
 * pure function of time, so a story can loop, pause, or show one still frame.
 */
import type { ReactNode } from "react";
import type { Pose } from "../figure";

export const VIEW = { w: 640, h: 360 };
/** y of the ground line, and the figure's size in every scene */
export const GROUND = 296;
export const SIZE = 0.3;

/** the mascot's own colours plus the product palette; scenes use nothing else */
export const C = {
  ink: "#242424",
  sky: "#2EB6FF",
  sky2: "#06CDFF",
  skyDeep: "#0A6FA8",
  skyTint: "#E6F5FF",
  noteSky: "#D9F1FF",
  lime: "#C2EB4D",
  limeDeep: "#6F9A00",
  limeTint: "#F1FAD6",
  white: "#FFFFFF",
  n50: "#F6F9FB",
  n100: "#EDF2F6",
  n200: "#DFE6EC",
  n300: "#C7D1DA",
  n400: "#9AA6B2",
  n700: "#3A424B",
  n900: "#16191D",
  rec: "#C2391B",
};

export interface StoryApi {
  /** pose the figure */
  fig: (pose: Pose) => void;
  /** move a scene part (data-s="name"): an SVG transform, and optionally its opacity */
  put: (name: string, transform: string, opacity?: number) => void;
  /** set any attribute on a scene part */
  attr: (name: string, attr: string, value: string) => void;
  show: (name: string, on: boolean) => void;
}

export interface Story {
  id: string;
  /** what is happening, for screen readers */
  label: string;
  /** seconds; the story loops after this */
  length: number;
  /** the moment shown when motion is reduced */
  still: number;
  /** the end does not meet the beginning: the stage dips to white at the seam */
  cut?: boolean;
  Scene: () => ReactNode;
  frame: (t: number, api: StoryApi) => void;
}

export const f = (v: number) => (Math.round(v * 100) / 100).toString();

/** where a point of the figure's picture (px, py) lands in a scene, for a figure standing at (x, y) */
export const at = (x: number, y: number, px: number, py: number, scale = SIZE): [number, number] => [x + (px - 225) * scale, y + (py - 507) * scale];

/**
 * Distance travelled by time t for a speed that changes over the story.
 * Scaled so one loop covers exactly `total`, which keeps scrolling scenery seamless.
 */
export function travel(speed: (t: number) => number, length: number, total: number) {
  const steps = Math.ceil(length * 60);
  const table = new Float64Array(steps + 1);
  for (let i = 1; i <= steps; i++) table[i] = table[i - 1] + Math.max(0, speed(((i - 0.5) / steps) * length));
  const k = total / (table[steps] || 1);
  return (t: number) => {
    const u = (((t % length) + length) % length) * (steps / length);
    const i = Math.min(steps - 1, Math.floor(u));
    return (table[i] + (table[i + 1] - table[i]) * (u - i)) * k;
  };
}

/** x of something fixed to scrolling ground: wraps every `period` so the strip never ends */
export const wrap = (x: number, scrolled: number, period: number, from = -80) => ((((x - scrolled - from) % period) + period) % period) + from;

export function Ground() {
  return <path d={`M24 ${GROUND}H616`} stroke={C.n200} strokeWidth="2" strokeLinecap="round" />;
}

export function Cloud({ name, w = 74 }: { name: string; w?: number }) {
  const h = w * 0.3;
  return (
    <g data-s={name}>
      <rect x={0} y={h * 0.45} width={w} height={h * 0.55} rx={h * 0.275} fill={C.n100} />
      <circle cx={w * 0.34} cy={h * 0.5} r={h * 0.5} fill={C.n100} />
      <circle cx={w * 0.62} cy={h * 0.58} r={h * 0.38} fill={C.n100} />
    </g>
  );
}

/** a tuft of grass standing on the ground at its own origin */
export function Tuft({ name }: { name: string }) {
  return (
    <g data-s={name}>
      <path d="M-9 0Q-10 -9 -14 -14Q-5 -11 -3 0ZM-2 0Q-1 -13 1 -21Q6 -11 5 0ZM6 0Q9 -8 15 -12Q13 -5 12 0Z" fill={C.lime} />
    </g>
  );
}
