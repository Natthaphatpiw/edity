"use client";

/**
 * น้อง Edity, the mascot. One component for every place it appears (editor helper, waiting
 * screen, empty states) so it always looks and moves the same.
 *
 * The figure is vector, traced from the brand picture, and poses itself for each action.
 * With "reduce motion" on it stands still in that action's pose.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/util/format";
import { MascotFigure, PICTURE, applyPose, mixPose, type Pose } from "./figure";
import { blink, bump, useClock, useReducedMotion, walkCycle } from "./motion";

export type MascotAction = "idle" | "walk" | "think" | "cheer" | "sleep";

export interface MascotProps {
  /** rendered width in px; height follows the figure's own ratio */
  size?: number;
  action?: MascotAction;
  /** 1 faces right (as drawn), -1 faces left */
  facing?: 1 | -1;
  /** hold the current pose: used while something more important is moving on screen */
  paused?: boolean;
  className?: string;
}

/** the pose for an action at time t (seconds) */
export function actionPose(action: MascotAction, t: number): Pose {
  switch (action) {
    case "walk":
      return { ...walkCycle(t * 7.4), blink: blink(t, 3.7) };
    case "think": {
      // looks up and to the side, the sparks take turns like a slow "thinking" light
      const sway = Math.sin(t * 1.3);
      return {
        bodyY: Math.sin(t * 1.8) * 2.5,
        bodyRot: -2.5 + sway * 1.2,
        eye2: "open",
        lookX: -0.35 + sway * 0.25,
        lookY: -0.75,
        blink: blink(t, 5.1),
        mouth: "flat",
        heldRot: -3 + sway * 1.5,
        sparks: 0.78 + 0.22 * Math.sin(t * 3.2),
        sparksRot: sway * 6,
      };
    }
    case "cheer": {
      // two small hops, then it rests a beat
      const u = t % 2.4;
      const h = bump(u, 0, 0.55) + bump(u, 0.6, 1.1) * 0.7;
      const land = bump(u, 0.52, 0.66) + bump(u, 1.08, 1.22);
      return {
        hop: h * 150,
        squash: 1 - land * 0.07,
        eye: "happy",
        eye2: "happy",
        mouth: "open",
        heldRot: -h * 9,
        heldY: -h * 16,
        handY: -h * 16,
        sparks: 1 + h * 0.5,
        sparksRot: h * 14,
        legL: h * 14,
        legR: -h * 14,
      };
    }
    case "sleep": {
      const breath = Math.sin(t * 1.1);
      return { bodyY: 6 + breath * 3.5, bodyRot: 3, squash: 0.985 + breath * 0.008, eye: "closed", eye2: "closed", mouth: "o", heldRot: 5, heldY: 10, handY: 10, sparks: 0 };
    }
    default: {
      // idle: breathes, blinks, glances aside once in a while
      const glance = bump(t % 9.5, 6.2, 8.4);
      return { bodyY: Math.sin(t * 1.7) * 2.2, blink: blink(t, 4.3), lookX: glance * 0.7, lookY: glance * 0.1, sparks: 1 + bump(t % 6.8, 5.6, 6.1) * 0.18 };
    }
  }
}

/** one calm frame of each action, for readers who asked for no motion */
const STILL_AT: Record<MascotAction, number> = { idle: 1, walk: 0.11, think: 0.6, cheer: 0.27, sleep: 0.4 };

export function Mascot({ size = 88, action = "idle", facing = 1, paused = false, className }: MascotProps) {
  const svg = useRef<SVGSVGElement>(null);
  const reduced = useReducedMotion();
  const from = useRef<{ pose: Pose; at: number } | null>(null);
  const shown = useRef<Pose>({});
  const still = reduced || paused;

  // a change of action glides from wherever the figure is, instead of snapping
  const prev = useRef(action);
  const clock = useClock((t) => {
    const root = svg.current?.firstElementChild;
    if (!root) return;
    if (prev.current !== action) {
      from.current = { pose: shown.current, at: t };
      prev.current = action;
    }
    let pose = actionPose(action, t);
    if (from.current) {
      const k = (t - from.current.at) / 0.28;
      if (k >= 1) from.current = null;
      else pose = mixPose(from.current.pose, pose, 1 - Math.pow(1 - k, 3));
    }
    pose = { ...pose, flip: facing === -1 };
    shown.current = pose;
    applyPose(root, pose);
  }, !still);

  useEffect(() => {
    const root = svg.current?.firstElementChild;
    if (!root || !still) return;
    const pose = { ...(reduced ? actionPose(action, STILL_AT[action]) : shown.current), flip: facing === -1 };
    if (reduced) prev.current = action;
    applyPose(root, pose);
  }, [still, reduced, action, facing, clock]);

  return (
    <svg
      ref={svg}
      viewBox={`-225 -507 ${PICTURE.w} ${PICTURE.h}`}
      width={size}
      height={(size * PICTURE.h) / PICTURE.w}
      aria-hidden
      focusable="false"
      className={cn("pointer-events-none select-none overflow-visible", className)}
    >
      <MascotFigure pose={{ flip: facing === -1 }} />
    </svg>
  );
}
