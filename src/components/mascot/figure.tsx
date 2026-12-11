"use client";

/**
 * The poseable น้อง Edity. An SVG <g> so it can stand in any scene; its own origin is the
 * ground between its feet, facing right as in the brand picture.
 *
 * Nothing here animates by itself. A pose is written straight onto the parts with applyPose(),
 * once per frame, without re-rendering React: see Mascot.tsx (the everyday figure) and
 * stories/ (the waiting-screen scenes).
 */
import { useId, type ReactNode } from "react";
import { BODY, HAND, LEG_L, LEG_R, PLAY } from "./paths";

/** the brand picture's box; (FOOT_X, FOOT_Y) in it is the figure's origin */
export const PICTURE = { w: 520, h: 508 };
const FOOT_X = 225;
const FOOT_Y = 507;

const INK = "#242424";
const STROKE = 8;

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

  /** the two lime sparks: 0 gone … 1 as drawn (above 1 pops) */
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
  eye2: "wink",
  blink: 0,
  lookX: 0,
  lookY: 0,
  mouth: "smile",
  held: "card",
  heldX: 0,
  heldY: 0,
  heldRot: 0,
  hand: true,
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
  set(root, "upper", "transform", `translate(0 ${n(p.bodyY)}) rotate(${n(p.bodyRot)} 250 430)`);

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
    set(root, "eye-open", "transform", `translate(0 ${n(222.5 * (1 - lid))}) scale(1 ${n(lid)})`);
    set(root, "pupil", "transform", `translate(${n(p.lookX * 8)} ${n(p.lookY * 10)})`);
  }
  if (open2) {
    set(root, "eye2-open", "transform", `translate(0 ${n(228 * (1 - lid))}) scale(1 ${n(lid)})`);
    set(root, "pupil2", "transform", `translate(${n(p.lookX * 6)} ${n(p.lookY * 9)})`);
  }

  show(root, "mouth-smile", p.mouth === "smile");
  show(root, "mouth-open", p.mouth === "open");
  show(root, "mouth-o", p.mouth === "o");
  show(root, "mouth-flat", p.mouth === "flat");

  show(root, "card", p.held === "card");
  show(root, "prop", p.held === "prop");
  set(root, "held", "transform", `translate(${n(p.heldX)} ${n(p.heldY)}) rotate(${n(p.heldRot)} 115 315)`);
  show(root, "hand", p.hand);
  set(root, "hand", "transform", `translate(${n(p.handX)} ${n(p.handY)}) rotate(${n(p.handRot)} 23 335)`);
  show(root, "hand2", p.hand2);
  if (p.hand2) set(root, "hand2", "transform", `translate(${n(p.hand2X)} ${n(p.hand2Y)}) rotate(${n(p.hand2Rot)}) scale(-1 1) translate(-23 -335)`);

  const s = Math.max(0, p.sparks);
  show(root, "sparks", s > 0.01);
  if (s > 0.01) {
    set(root, "sparks", "transform", `translate(100 62) rotate(${n(p.sparksRot)}) scale(${n(0.55 + 0.45 * s)}) translate(-100 -62)`);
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

/**
 * The figure's markup. Every moving part carries data-p so applyPose can find it.
 * Drawing order: shadow, legs, body, face, what it holds, hand, sparks.
 */
export function MascotFigure({ pose, held, className }: FigureProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = { ...REST, ...pose };
  const vis = (on: boolean) => (on ? "inline" : "none");
  const stroke = { fill: "none", stroke: INK, strokeWidth: STROKE, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  return (
    <g
      data-p="root"
      className={className}
      transform={`translate(${n(p.x)} ${n(p.y)}) rotate(${n(p.rot)}) scale(${n(p.scale * (p.flip ? -1 : 1))} ${n(p.scale)})`}
    >
      <ellipse data-p="shadow" display={vis(p.shadow > 0.01)} cx="18" cy="0" rx="150" ry="17" fill="#16191D" opacity={0.12 * p.shadow} />
      <g data-p="lift">
      <g transform={`translate(${-FOOT_X} ${-FOOT_Y})`}>
        <defs>
          <linearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1="304" y1="0" x2="216" y2="467">
            <stop offset="0" stopColor="#3EB7FC" />
            <stop offset="1" stopColor="#00D2FD" />
          </linearGradient>
          <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" y1="398" x2="0" y2="507">
            <stop offset="0" stopColor="#3EB7FC" />
            <stop offset="1" stopColor="#02D1FD" />
          </linearGradient>
          <linearGradient id={`${id}h`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="47" y2="0">
            <stop offset="0" stopColor="#3EB7FC" />
            <stop offset="1" stopColor="#00D2FD" />
          </linearGradient>
          <clipPath id={`${id}e`}>
            <ellipse cx="249.4" cy="222.5" rx="35.2" ry="56.8" transform="rotate(5.3 249.4 222.5)" />
          </clipPath>
          <clipPath id={`${id}e2`}>
            <ellipse cx="322" cy="228" rx="25" ry="46" transform="rotate(5 322 228)" />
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

          {/* the open eye of the brand picture */}
          <g data-p="eye-open" display={vis(p.eye === "open")}>
            <ellipse cx="249.4" cy="222.5" rx="35.2" ry="56.8" transform="rotate(5.3 249.4 222.5)" fill="#FDFDFD" />
            <g clipPath={`url(#${id}e)`}>
              <g data-p="pupil">
                <ellipse cx="258.2" cy="222.1" rx="20.6" ry="40.9" transform="rotate(3.6 258.2 222.1)" fill={INK} />
                <ellipse cx="244.9" cy="204.8" rx="4.3" ry="11.2" transform="rotate(12.8 244.9 204.8)" fill="#fff" />
              </g>
            </g>
          </g>
          <path data-p="eye-closed" display={vis(p.eye === "closed")} d="M221 224Q249 247 278 226" {...stroke} />
          <path data-p="eye-happy" display={vis(p.eye === "happy")} d="M220 238Q249 196 279 238" {...stroke} />

          {/* the other eye: winking as drawn, or open, shut, smiling */}
          <path data-p="eye2-wink" display={vis(p.eye2 === "wink")} d="M344 195L297 235.5Q322 238 347.5 253.5" {...stroke} />
          <g data-p="eye2-open" display={vis(p.eye2 === "open")}>
            <ellipse cx="322" cy="228" rx="25" ry="46" transform="rotate(5 322 228)" fill="#FDFDFD" />
            <g clipPath={`url(#${id}e2)`}>
              <g data-p="pupil2">
                <ellipse cx="328.5" cy="228" rx="14.6" ry="33" transform="rotate(4 328.5 228)" fill={INK} />
                <ellipse cx="319" cy="214" rx="3.2" ry="8.6" transform="rotate(12 319 214)" fill="#fff" />
              </g>
            </g>
          </g>
          <path data-p="eye2-closed" display={vis(p.eye2 === "closed")} d="M300 231Q323 250 347 233" {...stroke} />
          <path data-p="eye2-happy" display={vis(p.eye2 === "happy")} d="M300 243Q324 207 348 243" {...stroke} />

          <path data-p="mouth-smile" display={vis(p.mouth === "smile")} d="M263 313.5C286 315.5 318 311 340 297.5C355 288 365 277 371 266" {...stroke} />
          <path
            data-p="mouth-open"
            display={vis(p.mouth === "open")}
            d="M268 297C297 303 336 296 366 275C366 312 345 336 315 337C289 338 271 322 268 297Z"
            fill={INK}
            stroke={INK}
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <ellipse data-p="mouth-o" display={vis(p.mouth === "o")} cx="320" cy="302" rx="11" ry="13" transform="rotate(-12 320 302)" fill={INK} />
          <path data-p="mouth-flat" display={vis(p.mouth === "flat")} d="M284 311Q316 309 350 297" {...stroke} />

          <g data-p="held">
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
            <path d="M103.2 16.6L129.4 47.8M64.3 84.5L99.9 95.1" stroke="#C2EB4D" strokeWidth="34.5" strokeLinecap="round" fill="none" />
          </g>
        </g>
      </g>
      </g>
    </g>
  );
}
