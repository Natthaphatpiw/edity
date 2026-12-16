"use client";

/**
 * The poseable น้อง Edity. An SVG <g> so it can stand in any scene; its own origin is the
 * ground between its feet, facing as in the brand picture (public/brand/edity-star.webp).
 *
 * Nothing here animates by itself. A pose is written straight onto the parts with applyPose(),
 * once per frame, without re-rendering React: see Mascot.tsx (the everyday figure) and
 * stories/ (the waiting-screen scenes).
 */
import { useId, type ReactNode } from "react";
import { BODY, HAND, LEG_L, LEG_R, PLAY } from "./paths";

const FOOT_X = 225;
const FOOT_Y = 508;
/** the box the whole figure fills, around its origin: the ground between the feet, (FOOT_X, FOOT_Y) in the drawing */
export const PICTURE = { x: -28 - FOOT_X, y: -2 - FOOT_Y, w: 520, h: 512 };

const INK = "#1D1E21";
/** the line of shut and smiling eyes; the mouth is thicker, as in the brand picture */
const STROKE = 14;
const MOUTH = 23;
/** where a card or prop sits against the body, and the hand with it */
export const HOLD = { x: -40, y: 22 };

export type EyeLook = "open" | "closed" | "happy";
export type Eye2Look = "wink" | EyeLook;
export type MouthLook = "smile" | "open" | "o" | "flat";

export interface Pose {
  /** where the feet stand, in the parent's units */
  x?: number;
  y?: number;
  /** 1 = the picture's own pixels */
  scale?: number;
  /** faces left */
  flip?: boolean;
  /** lean of the whole figure, degrees, about the feet */
  rot?: number;
  /** 1 = none; below 1 presses the figure toward the ground and widens it */
  squash?: number;
  /** height off the ground in the parent's units; the shadow stays down and shrinks */
  hop?: number;

  /** everything above the legs: lift (picture px, up is negative) and tilt */
  bodyY?: number;
  bodyRot?: number;

  /** hip swing in degrees (positive swings the foot forward, toward the right) and foot lift */
  legL?: number;
  legR?: number;
  liftL?: number;
  liftR?: number;

  eye?: EyeLook;
  eye2?: Eye2Look;
  /** 0 open … 1 shut, for a quick blink of whichever eyes are open */
  blink?: number;
  /** where the pupils point, -1…1 */
  lookX?: number;
  lookY?: number;
  mouth?: MouthLook;

  /** what the hand holds: the play card, nothing, or the scene's own prop (the `held` slot) */
  held?: "card" | "none" | "prop";
  heldX?: number;
  heldY?: number;
  heldRot?: number;
  /** the hand that holds the card; false tucks it away */
  hand?: boolean;
  handX?: number;
  handY?: number;
  handRot?: number;
  /** a second hand, mirrored, for things held with both: where its centre is, in picture px */
  hand2?: boolean;
  hand2X?: number;
  hand2Y?: number;
  hand2Rot?: number;

  /** the two lime dashes beside the head: 0 gone … 1 as drawn (above 1 pops) */
  sparks?: number;
  sparksRot?: number;
  /** ground shadow: 0 none … 1 standing */
  shadow?: number;
}

export const REST: Required<Pose> = {
  x: 0,
  y: 0,
  scale: 1,
  flip: false,
  rot: 0,
  squash: 1,
  hop: 0,
  bodyY: 0,
  bodyRot: 0,
  legL: 0,
  legR: 0,
  liftL: 0,
  liftR: 0,
  eye: "open",
  eye2: "open",
  blink: 0,
  lookX: 0,
  lookY: 0,
  mouth: "smile",
  held: "none",
  heldX: 0,
  heldY: 0,
  heldRot: 0,
  hand: false,
  handX: 0,
  handY: 0,
  handRot: 0,
  hand2: false,
  hand2X: 300,
  hand2Y: 360,
  hand2Rot: 0,
  sparks: 1,
  sparksRot: 0,
  shadow: 0,
};

/** the eyes as measured: the white, the pupil and its light */
const EYE = { x: 189.4, y: 228.3, rx: 41.6, ry: 67, turn: 3, px: 199.2, py: 227.2, prx: 25.5, pry: 47.3, lx: 186.8, ly: 205 };
const EYE2 = { x: 262.2, y: 237.6, rx: 38, ry: 63.4, turn: 3, px: 266, py: 237.1, prx: 25.3, pry: 46.2, lx: 255.4, ly: 216 };

const n = (v: number) => (Math.round(v * 100) / 100).toString();
const parts = new WeakMap<Element, Record<string, SVGElement | null>>();

function part(root: Element, name: string) {
  let map = parts.get(root);
  if (!map) parts.set(root, (map = {}));
  if (!(name in map)) map[name] = root.querySelector<SVGElement>(`[data-p="${name}"]`);
  return map[name];
}

function set(root: Element, name: string, attr: string, value: string) {
  const el = part(root, name);
  if (el && el.getAttribute(attr) !== value) el.setAttribute(attr, value);
}

const show = (root: Element, name: string, on: boolean) => set(root, name, "display", on ? "inline" : "none");

/** write a pose onto a figure; anything left out goes back to the resting pose */
export function applyPose(root: Element, pose: Pose) {
  const p = { ...REST, ...pose };
  const sx = p.scale * (1 + (1 - p.squash) * 0.55) * (p.flip ? -1 : 1);
  const sy = p.scale * p.squash;
  root.setAttribute("transform", `translate(${n(p.x)} ${n(p.y)}) rotate(${n(p.rot)}) scale(${n(sx)} ${n(sy)})`);

  set(root, "lift", "transform", `translate(0 ${n(-p.hop / (sy || 1))})`);
  set(root, "legL", "transform", `translate(0 ${n(-p.liftL)}) rotate(${n(-p.legL)} 203 398)`);
  set(root, "legR", "transform", `translate(0 ${n(-p.liftR)}) rotate(${n(-p.legR)} 250 398)`);
  set(root, "upper", "transform", `translate(0 ${n(p.bodyY)}) rotate(${n(p.bodyRot)} 232 430)`);

  const open1 = p.eye === "open";
  const open2 = p.eye2 === "open";
  const lid = 1 - Math.min(1, Math.max(0, p.blink)) * 0.93;
  show(root, "eye-open", open1);
  show(root, "eye-closed", p.eye === "closed");
  show(root, "eye-happy", p.eye === "happy");
  show(root, "eye2-wink", p.eye2 === "wink");
  show(root, "eye2-open", open2);
  show(root, "eye2-closed", p.eye2 === "closed");
  show(root, "eye2-happy", p.eye2 === "happy");
  if (open1) {
    set(root, "eye-open", "transform", `translate(0 ${n(EYE.y * (1 - lid))}) scale(1 ${n(lid)})`);
    set(root, "pupil", "transform", `translate(${n(p.lookX * 11)} ${n(p.lookY * 14)})`);
  }
  if (open2) {
    set(root, "eye2-open", "transform", `translate(0 ${n(EYE2.y * (1 - lid))}) scale(1 ${n(lid)})`);
    set(root, "pupil2", "transform", `translate(${n(p.lookX * 10)} ${n(p.lookY * 13)})`);
  }

  show(root, "mouth-smile", p.mouth === "smile");
  show(root, "mouth-open", p.mouth === "open");
  show(root, "mouth-o", p.mouth === "o");
  show(root, "mouth-flat", p.mouth === "flat");

  show(root, "card", p.held === "card");
  show(root, "prop", p.held === "prop");
  set(root, "held", "transform", `translate(${n(p.heldX + HOLD.x)} ${n(p.heldY + HOLD.y)}) rotate(${n(p.heldRot)} 115 315)`);
  show(root, "hand", p.hand);
  set(root, "hand", "transform", `translate(${n(p.handX + HOLD.x)} ${n(p.handY + HOLD.y)}) rotate(${n(p.handRot)} 23 335)`);
  show(root, "hand2", p.hand2);
  if (p.hand2) set(root, "hand2", "transform", `translate(${n(p.hand2X)} ${n(p.hand2Y)}) rotate(${n(p.hand2Rot)}) scale(-1 1) translate(-23 -335)`);

  const s = Math.max(0, p.sparks);
  show(root, "sparks", s > 0.01);
  if (s > 0.01) {
    set(root, "sparks", "transform", `translate(64 104) rotate(${n(p.sparksRot)}) scale(${n(0.55 + 0.45 * s)}) translate(-64 -104)`);
    set(root, "sparks", "opacity", n(Math.min(1, s)));
  }

  const sh = Math.max(0, p.shadow);
  show(root, "shadow", sh > 0.01);
  if (sh > 0.01) {
    // the shadow stays on the ground at its own size while the figure squashes or hops
    const k = p.scale / (1 + Math.max(0, p.hop) / (160 * p.scale));
    set(root, "shadow", "transform", `scale(${n(k / Math.abs(sx || 1))} ${n(k / (sy || 1))})`);
    set(root, "shadow", "opacity", n((0.12 * sh) / (1 + Math.max(0, p.hop) / (220 * p.scale))));
  }
}

/** mix two poses: numbers glide, looks (eyes, mouth, what is held) switch at the halfway point */
export function mixPose(a: Pose, b: Pose, k: number): Pose {
  const A = { ...REST, ...a };
  const B = { ...REST, ...b };
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(REST) as (keyof Pose)[]) {
    const va = A[key];
    const vb = B[key];
    out[key] = typeof va === "number" && typeof vb === "number" ? va + (vb - va) * k : k < 0.5 ? va : vb;
  }
  return out as Pose;
}

export interface FigureProps {
  /** the pose it is first drawn in (applyPose takes over after mount) */
  pose?: Pose;
  /** the scene's own thing to hold, drawn in picture px where the card would be; shown when pose.held is "prop" */
  held?: ReactNode;
  className?: string;
}

/** light and shade of the brand picture as soft spots on the flat body: [x, y, rx, ry, colour, strength] */
const SPOTS: [number, number, number, number, string, number][] = [
  [122, 66, 98, 122, "#E9F8FF", 0.46],
  [6, 226, 118, 88, "#D6F6FF", 0.6],
  [70, 418, 84, 74, "#7CF3FF", 0.6],
  [346, 404, 88, 76, "#38E4FF", 0.4],
  [372, 70, 78, 92, "#FFFFFF", 0.14],
  [424, 112, 100, 128, "#0077DB", 0.62],
  [486, 268, 96, 106, "#0A86E4", 0.5],
  [428, 356, 78, 78, "#0090E6", 0.34],
  [296, 70, 76, 56, "#0A86E4", 0.22],
  [224, 426, 112, 44, "#0093DE", 0.34],
];

/**
 * The figure's markup. Every moving part carries data-p so applyPose can find it.
 * Drawing order: shadow, legs, body, face, what it holds, hand, sparks.
 */
export function MascotFigure({ pose, held, className }: FigureProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = { ...REST, ...pose };
  const vis = (on: boolean) => (on ? "inline" : "none");
  const line = (width: number) => ({ fill: "none", stroke: INK, strokeWidth: width, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
  const stroke = line(STROKE);
  const mouth = line(MOUTH);
  const eyeball = (e: typeof EYE, part: string, clip: string) => (
    <>
      {/* a thin shade under the white, then the white itself */}
      <ellipse cx={e.x + 2} cy={e.y + 4} rx={e.rx + 2} ry={e.ry + 2} transform={`rotate(${e.turn} ${e.x} ${e.y})`} fill="#0668B8" opacity="0.28" />
      <ellipse cx={e.x} cy={e.y} rx={e.rx} ry={e.ry} transform={`rotate(${e.turn} ${e.x} ${e.y})`} fill={`url(#${id}w)`} />
      <g clipPath={`url(#${clip})`}>
        <g data-p={part}>
          <ellipse cx={e.px} cy={e.py} rx={e.prx} ry={e.pry} transform={`rotate(${e.turn} ${e.px} ${e.py})`} fill={INK} />
          <ellipse cx={e.lx} cy={e.ly} rx="6.3" ry="12.4" transform={`rotate(10 ${e.lx} ${e.ly})`} fill="#fff" />
        </g>
      </g>
    </>
  );

  return (
    <g
      data-p="root"
      className={className}
      transform={`translate(${n(p.x)} ${n(p.y)}) rotate(${n(p.rot)}) scale(${n(p.scale * (p.flip ? -1 : 1))} ${n(p.scale)})`}
    >
      <ellipse data-p="shadow" display={vis(p.shadow > 0.01)} cx="6" cy="0" rx="150" ry="17" fill="#16191D" opacity={0.12 * p.shadow} />
      <g data-p="lift">
        <g transform={`translate(${-FOOT_X} ${-FOOT_Y})`}>
          <defs>
            <linearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1="250" y1="0" x2="216" y2="467">
              <stop offset="0" stopColor="#4ABBFF" />
              <stop offset="0.55" stopColor="#2FB6FD" />
              <stop offset="1" stopColor="#0CCBFC" />
            </linearGradient>
            <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" y1="404" x2="0" y2="509">
              <stop offset="0" stopColor="#1795E4" />
              <stop offset="0.45" stopColor="#2CB3FB" />
              <stop offset="1" stopColor="#12BEF8" />
            </linearGradient>
            <linearGradient id={`${id}h`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="47" y2="0">
              <stop offset="0" stopColor="#5CC8FF" />
              <stop offset="1" stopColor="#12BEF8" />
            </linearGradient>
            <linearGradient id={`${id}w`} x1="0.25" y1="0" x2="0.8" y2="1">
              <stop offset="0.45" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#D9E1E9" />
            </linearGradient>
            <linearGradient id={`${id}s`} x1="0" y1="0" x2="0.6" y2="1">
              <stop offset="0" stopColor="#D3F53F" />
              <stop offset="1" stopColor="#ACDF12" />
            </linearGradient>
            {SPOTS.map(([, , , , color, strength], i) => (
              <radialGradient key={i} id={`${id}t${i}`}>
                <stop offset="0" stopColor={color} stopOpacity={strength} />
                <stop offset="0.5" stopColor={color} stopOpacity={strength * 0.5} />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </radialGradient>
            ))}
            <clipPath id={`${id}c`}>
              <path d={BODY} />
            </clipPath>
            <clipPath id={`${id}e`}>
              <ellipse cx={EYE.x} cy={EYE.y} rx={EYE.rx} ry={EYE.ry} transform={`rotate(${EYE.turn} ${EYE.x} ${EYE.y})`} />
            </clipPath>
            <clipPath id={`${id}e2`}>
              <ellipse cx={EYE2.x} cy={EYE2.y} rx={EYE2.rx} ry={EYE2.ry} transform={`rotate(${EYE2.turn} ${EYE2.x} ${EYE2.y})`} />
            </clipPath>
          </defs>

          <g data-p="legL">
            <path d={LEG_L} fill={`url(#${id}l)`} />
          </g>
          <g data-p="legR">
            <path d={LEG_R} fill={`url(#${id}l)`} />
          </g>

          <g data-p="upper">
            <path d={BODY} fill={`url(#${id}b)`} />
            <g clipPath={`url(#${id}c)`}>
              {SPOTS.map(([x, y, rx, ry], i) => (
                <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${id}t${i})`} />
              ))}
            </g>

            {/* the far eye first: the near one stands a little over it */}
            <path data-p="eye2-wink" display={vis(p.eye2 === "wink")} d="M290 208L243 243Q270 245 295 264" {...stroke} />
            <g data-p="eye2-open" display={vis(p.eye2 === "open")}>
              {eyeball(EYE2, "pupil2", `${id}e2`)}
            </g>
            <path data-p="eye2-closed" display={vis(p.eye2 === "closed")} d="M241 238Q268 264 295 241" {...stroke} />
            <path data-p="eye2-happy" display={vis(p.eye2 === "happy")} d="M240 258Q267 208 295 258" {...stroke} />

            <g data-p="eye-open" display={vis(p.eye === "open")}>
              {eyeball(EYE, "pupil", `${id}e`)}
            </g>
            <path data-p="eye-closed" display={vis(p.eye === "closed")} d="M155 232Q184 259 213 234" {...stroke} />
            <path data-p="eye-happy" display={vis(p.eye === "happy")} d="M154 250Q184 198 213 250" {...stroke} />

            {/* the smile runs to one side and ends in a short cheek line */}
            <g data-p="mouth-smile" display={vis(p.mouth === "smile")}>
              <path d="M139.4 305.8C163 329 195 340.6 225.2 340.6C266 340.6 312 324 336 272M322 257.4L352.6 270.6" {...mouth} />
              <path d="M141 301C165 324 197 334.5 225.2 334.5C262 334.5 302 321 326 282" {...line(3.4)} stroke="#fff" opacity="0.16" />
            </g>
            <g data-p="mouth-open" display={vis(p.mouth === "open")}>
              <path d="M146 303C190 321 276 318 330 284C334 336 296 368 240 369C190 369 154 345 146 303Z" fill={INK} stroke={INK} strokeWidth="12" strokeLinejoin="round" />
              <path d="M196 358C212 336 262 333 286 350C273 362 257 367 240 368C223 368 208 365 196 358Z" fill="#FF7D8C" />
            </g>
            <ellipse data-p="mouth-o" display={vis(p.mouth === "o")} cx="238" cy="333" rx="17" ry="20" transform="rotate(-8 238 333)" fill={INK} />
            <path data-p="mouth-flat" display={vis(p.mouth === "flat")} d="M184 330Q240 337 298 318" {...line(19)} />

            <g data-p="held" transform={`translate(${HOLD.x} ${HOLD.y})`}>
              <g data-p="card" display={vis(p.held === "card")}>
                <rect width="201" height="166.5" rx="13" transform="translate(2.4 234.4) rotate(-9.9)" fill="#fff" stroke="#D9ECFA" strokeWidth="1" />
                <path d={PLAY} fill="#3FB8FF" />
              </g>
              <g data-p="prop" display={vis(p.held === "prop")}>
                {held}
              </g>
            </g>
            <g data-p="hand" display={vis(p.hand)}>
              <path d={HAND} fill={`url(#${id}h)`} />
            </g>
            <g data-p="hand2" display={vis(p.hand2)}>
              <path d={HAND} fill={`url(#${id}h)`} />
            </g>

            <g data-p="sparks" display={vis(p.sparks > 0.01)}>
              {/* filled pills, not strokes: a gradient needs a box to run through */}
              <rect x="31.9" y="23.6" width="34.2" height="77.4" rx="17.1" transform="rotate(-28.7 49 62.3)" fill={`url(#${id}s)`} />
              <rect x="-10" y="75.6" width="34.2" height="75.4" rx="17.1" transform="rotate(-55.3 7.1 113.3)" fill={`url(#${id}s)`} />
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}
