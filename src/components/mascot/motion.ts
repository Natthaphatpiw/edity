"use client";

/** Small helpers for moving น้อง Edity: easing, a clock that stops when it should, a walk cycle. */
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Pose } from "./figure";

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** exponential ease-out: fast start, long settle */
export const easeOut = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
export const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
/** 0 before `a`, 1 after `b`, eased in between */
export const span = (t: number, a: number, b: number, ease: (k: number) => number = easeInOut) => ease(clamp01((t - a) / (b - a)));
/** 1 only between a and b, with soft edges of `edge` seconds */
export const during = (t: number, a: number, b: number, edge = 0.25) => clamp01((t - a) / edge) * clamp01((b - t) / edge);
/** a single hump 0→1→0 between a and b */
export const bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));

/** a blink now and then: 0 open … 1 shut */
export function blink(t: number, every = 4.3, offset = 0) {
  const u = (((t + offset) % every) + every) % every;
  return u < 0.16 ? Math.sin((u / 0.16) * Math.PI) : 0;
}

/** how far a leg swings to each side, degrees */
const SWING = 19;
/** -1 back … 1 forward. In the air it swings; on the ground it goes back evenly, as fast as the ground passes */
const swing = (phase: number) => {
  if (Math.cos(phase) > 0) return Math.sin(phase);
  const u = (((phase - Math.PI / 2) / (2 * Math.PI)) % 1 + 1) % 1;
  return 1 - 4 * u;
};
/** how much a leg is raised (or let down) so that its sole still touches the ground at this angle; measured from its shape */
const footing = (deg: number) => (deg > 0 ? deg * (0.75 - 0.0062 * deg) : deg * (0.37 - 0.0042 * deg));

/** legs and body for one point `phase` (radians) of a walk; `amount` 0…1 fades it in and out */
export function walkCycle(phase: number, amount = 1): Pose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const lift = (v: number) => (v > 0 ? v * 10 * amount : 0);
  const legL = swing(phase) * SWING * amount;
  const legR = swing(phase + Math.PI) * SWING * amount;
  return {
    legL,
    legR,
    liftL: lift(c) + footing(legL),
    liftR: lift(-c) + footing(-legR),
    bodyY: -Math.abs(c) * 7 * amount,
    bodyRot: s * 1.6 * amount,
  };
}
/**
 * Ground covered per radian of walk phase, in picture px (multiply by the figure's scale, and by
 * `amount`). Move the figure by this and the foot on the ground stays where it was put.
 */
export const STRIDE = 23;

function subscribeMotion(cb: () => void) {
  const m = window.matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
/** true when the reader asked the system for less motion */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/**
 * Calls `frame(t)` with seconds of running time on every animation frame while `running`.
 * Time only advances while the tab is visible, so a scene picks up where it stopped.
 */
export function useClock(frame: (t: number, dt: number) => void, running = true) {
  const fn = useRef(frame);
  useEffect(() => {
    fn.current = frame;
  });
  const time = useRef(0);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      time.current += dt;
      fn.current(time.current, dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return time;
}
