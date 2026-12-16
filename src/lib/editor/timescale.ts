/**
 * The timeline's zoom, from a whole long clip on one screen down to one microsecond per tick.
 * Pure numbers, no DOM, so the scale can be checked on its own.
 */

/** the finest step a person can read and set, in seconds */
export const TICK_MIN = 1e-6;

/** px per second: a ten minute clip still fits, and a 0.000001 s tick still has room for its label */
export const PPS_MIN = 1;
export const PPS_MAX = 1.3e8;
/** where everyday cutting ends and the close-up range begins (the slider gives the first part most of its length) */
const PPS_KNEE = 400;
const KNEE_AT = 0.62;

const COARSE = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];
const STEPS = [...[-6, -5, -4, -3, -2, -1].flatMap((e) => [1, 2, 5].map((m) => Number(`${m}e${e}`))), ...COARSE];

/** digits after the point needed to tell two neighbouring ticks apart */
export const decimalsFor = (step: number) => (step >= 1 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)));

/** room one label needs, px */
const labelRoom = (decimals: number) => 62 + (decimals ? 6 + decimals * 7.5 : 0);

export interface Tick {
  /** seconds between two labels */
  step: number;
  /** unlabelled marks between two labels */
  minor: number;
  decimals: number;
}

export function tickFor(pps: number): Tick {
  const step = STEPS.find((s) => s * pps >= labelRoom(decimalsFor(s))) ?? STEPS[STEPS.length - 1];
  const lead = step >= 1 ? step : Math.round(step / 10 ** Math.floor(Math.log10(step) + 1e-9));
  const minor = step >= 10 ? ({ 10: 5, 15: 3, 30: 3, 60: 6, 120: 4, 300: 5, 600: 5, 1800: 6 }[step] ?? 5) : lead === 2 ? 4 : 5;
  // below a microsecond there is nothing to mark
  return { step, minor: step / minor < TICK_MIN * 0.99 ? 1 : minor, decimals: decimalsFor(step) };
}

/** the zoom at which `step` is the labelled tick, with a little air */
export const ppsForStep = (step: number) => clampPps((labelRoom(decimalsFor(step)) / step) * 1.08);

export const clampPps = (v: number) => Math.max(PPS_MIN, Math.min(PPS_MAX, v));

/** slider position 0..1 <-> px per second */
export function sliderToPps(at: number) {
  const p = Math.max(0, Math.min(1, at));
  return p <= KNEE_AT ? PPS_MIN * (PPS_KNEE / PPS_MIN) ** (p / KNEE_AT) : PPS_KNEE * (PPS_MAX / PPS_KNEE) ** ((p - KNEE_AT) / (1 - KNEE_AT));
}
export function ppsToSlider(pps: number) {
  return pps <= PPS_KNEE ? (KNEE_AT * Math.log(pps / PPS_MIN)) / Math.log(PPS_KNEE / PPS_MIN) : KNEE_AT + ((1 - KNEE_AT) * Math.log(pps / PPS_KNEE)) / Math.log(PPS_MAX / PPS_KNEE);
}

/** times a person sets by hand sit on whole microseconds */
export const roundTime = (t: number) => Math.round(t * 1e6) / 1e6;

/** 00:04 / 00:04.25 / 00:04.123456. Digits are cut, not rounded, so the clock never shows a moment still ahead */
export function fmtClock(t: number, decimals = 0) {
  const unit = 10 ** decimals;
  // the small nudge undoes binary rounding (0.29 * 100 is 28.999…)
  const ticks = Math.floor(Math.max(0, t) * unit + 1e-4);
  const whole = Math.floor(ticks / unit);
  const base = `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
  return decimals ? `${base}.${String(ticks % unit).padStart(decimals, "0")}` : base;
}

/** "4", "4.25", "1:02.5" or "00:01:02.123456" typed into the clock; null when it is not a time */
export function parseClock(text: string): number | null {
  const parts = text.trim().replace(",", ".").split(":");
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d*\.?\d*$/.test(p) || p === "" || p === ".")) return null;
  return roundTime(parts.reduce((sum, p) => sum * 60 + parseFloat(p), 0));
}

/** "1 วิ", "0.000001 วิ", "2 นาที": how far apart two labelled ticks are */
export const stepLabel = (step: number) => (step >= 60 ? `${step / 60} นาที` : `${step >= 1 ? step : step.toFixed(decimalsFor(step))} วิ`);
