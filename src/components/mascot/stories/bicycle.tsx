"use client";

/** A bike ride: an easy stretch, a hill that takes some effort, and the long roll down the other side. */
import { HOLD, MascotFigure } from "../figure";
import { bump, clamp01 } from "../motion";
import { C, Cloud, GROUND, Tuft, f, type Story } from "./kit";

const T = 16;
const R = 28;
/** one loop of road; a whole number of quarter wheel turns and crank turns, so the seam cannot be seen */
const ROAD = R * (Math.PI / 2) * 32;
const CRANK = ROAD / (2 * Math.PI * 9);
const HILL = { from: 560, to: 1100, height: 46 };
const BIKE_X = 300;
const REAR = -66;
const FRONT = 68;
const SCALE = 0.25;
/** where the figure sits on the bike, and the middle of the cranks */
const SEAT = { x: -4, y: -20 };
const HUB = { x: -3.5, y: -29 };
const ARM = 9;

function height(x: number) {
  const u = ((x % ROAD) + ROAD) % ROAD;
  if (u < HILL.from || u > HILL.to) return 0;
  return HILL.height * (0.5 - 0.5 * Math.cos((2 * Math.PI * (u - HILL.from)) / (HILL.to - HILL.from)));
}
function slope(x: number) {
  return (height(x + 4) - height(x - 4)) / 8;
}

/** how far along the road it is at time t: slower uphill, faster down, one loop in exactly T */
const along = (() => {
  const steps = 720;
  const time = new Float64Array(steps + 1);
  for (let i = 1; i <= steps; i++) {
    const x = ((i - 0.5) / steps) * ROAD + BIKE_X;
    time[i] = time[i - 1] + 1 / Math.max(0.3, 1 - 3.1 * slope(x));
  }
  const k = T / time[steps];
  return (t: number) => {
    const u = (((t % T) + T) % T) / k;
    let i = 0;
    let j = steps;
    while (j - i > 1) {
      const m = (i + j) >> 1;
      if (time[m] <= u) i = m;
      else j = m;
    }
    return ((i + (u - time[i]) / (time[j] - time[i])) / steps) * ROAD;
  };
})();

const LAND = (() => {
  let d = `M0 ${GROUND}`;
  for (let x = 10; x <= ROAD + 0.5; x += 10) d += `L${f(Math.min(x, ROAD))} ${f(GROUND - height(x))}`;
  return d;
})();

function Land() {
  return (
    <>
      <path d={LAND} fill="none" stroke={C.n200} strokeWidth="2" strokeLinecap="round" />
      <g transform={`translate(150 ${GROUND})`}>
        <Tuft name="" />
      </g>
      <g transform={`translate(420 ${GROUND}) scale(0.8)`}>
        <Tuft name="" />
      </g>
      <g transform={`translate(1230 ${GROUND}) scale(1.1)`}>
        <Tuft name="" />
      </g>
      {/* a signpost at the foot of the hill, a flag on top of it */}
      <g transform={`translate(500 ${GROUND})`}>
        <path d="M0 0V-44" stroke={C.n300} strokeWidth="4" strokeLinecap="round" />
        <path d="M-20 -62H14L26 -52L14 -42H-20Z" fill={C.sky} />
      </g>
      <g transform={`translate(${(HILL.from + HILL.to) / 2} ${GROUND - HILL.height})`}>
        <path d="M0 0V-40" stroke={C.n300} strokeWidth="4" strokeLinecap="round" />
        <path d="M2 -40L30 -31L2 -22Z" fill={C.lime} />
      </g>
    </>
  );
}

function Wheel({ name }: { name: string }) {
  return (
    <g data-s={name}>
      <circle r={R - 2.5} fill={C.white} stroke={C.n900} strokeWidth="5" />
      <path d={`M${-(R - 6)} 0H${R - 6}M0 ${-(R - 6)}V${R - 6}`} stroke={C.n300} strokeWidth="2.4" strokeLinecap="round" />
      <circle r="4" fill={C.n900} />
    </g>
  );
}

/** the handlebar, drawn where the figure's hand can hold it (picture px) */
function Bar() {
  return (
    <>
      <path d="M470 392L452 300" stroke={C.skyDeep} strokeWidth="20" strokeLinecap="round" />
      <path d="M424 304L478 294" stroke={C.ink} strokeWidth="22" strokeLinecap="round" />
    </>
  );
}

export const bicycle: Story = {
  id: "bicycle",
  label: "น้อง Edity ปั่นจักรยาน ขึ้นเนินแล้วไหลลงอีกฝั่ง",
  length: T,
  still: 2.2,
  Scene: () => (
    <>
      <Cloud name="cloud1" w={84} />
      <Cloud name="cloud2" w={60} />
      <g data-s="land">
        <Land />
        <g transform={`translate(${f(ROAD)} 0)`}>
          <Land />
        </g>
      </g>
      <g data-s="wind">
        <path d="M0 0H34M10 16H52M-6 32H26" stroke={C.n300} strokeWidth="3" strokeLinecap="round" />
      </g>
      <g data-s="bike">
        <ellipse cx="0" cy="0" rx="92" ry="5" fill={C.n900} opacity="0.1" />
        <path
          d={`M${REAR} ${-R}L${HUB.x} ${HUB.y}L46 -62L${FRONT} ${-R}M${REAR} ${-R}L-14 -58L${HUB.x} ${HUB.y}`}
          fill="none"
          stroke={C.skyDeep}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g transform={`translate(${REAR} ${-R})`}>
          <Wheel name="wheelR" />
        </g>
        <g transform={`translate(${FRONT} ${-R})`}>
          <Wheel name="wheelF" />
        </g>
        <g data-s="sweat">
          <path d="M0 -6C4 -1 5 2 0 5C-5 2 -4 -1 0 -6Z" fill={C.sky} />
          <path d="M-16 6C-12 11 -11 14 -16 17C-21 14 -20 11 -16 6Z" fill={C.sky} />
        </g>
        <MascotFigure pose={{ x: SEAT.x, y: SEAT.y, scale: SCALE, held: "prop", hand: false }} held={<Bar />} />
        <g transform={`translate(${HUB.x} ${HUB.y})`}>
          <g data-s="crank">
            <path d={`M${-ARM} 0H${ARM}`} stroke={C.n700} strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <rect data-s="pedalA" x="-7" y="-2" width="14" height="4.4" rx="2.2" fill={C.ink} />
          <rect data-s="pedalB" x="-7" y="-2" width="14" height="4.4" rx="2.2" fill={C.ink} />
          <circle r="3.4" fill={C.n700} />
        </g>
      </g>
    </>
  ),
  frame: (t, api) => {
    const x = along(t);
    const here = x + BIKE_X;
    const hr = height(here + REAR);
    const hf = height(here + FRONT);
    const tilt = (Math.atan2(hr - hf, FRONT - REAR) * 180) / Math.PI;
    const s = slope(here);
    const up = clamp01(s / 0.16);
    const down = clamp01(-s / 0.14);
    const turn = x / CRANK;
    // rocking with each push on the pedals, harder on the way up
    const rock = Math.sin(turn) * (0.7 + 1.6 * up) * (1 - down);

    api.put("land", `translate(${f(-x)} 0)`);
    api.put("cloud1", `translate(${f(((((120 - x * 0.12) % 760) + 760) % 760) - 100)} 44)`);
    api.put("cloud2", `translate(${f(((((470 - x * 0.2) % 760) + 760) % 760) - 100)} 82)`);
    api.put("bike", `translate(${BIKE_X} ${f(GROUND - (hr + hf) / 2)}) rotate(${f(tilt + rock)})`);
    api.put("wheelR", `rotate(${f(((x / R) * 180) / Math.PI)})`);
    api.put("wheelF", `rotate(${f(((x / R) * 180) / Math.PI)})`);
    api.put("crank", `rotate(${f((turn * 180) / Math.PI)})`);
    const ax = ARM * Math.cos(turn);
    const ay = ARM * Math.sin(turn);
    api.put("pedalA", `translate(${f(ax)} ${f(ay)})`);
    api.put("pedalB", `translate(${f(-ax)} ${f(-ay)})`);

    api.show("sweat", up > 0.35);
    const drip = (t * 1.6) % 1;
    api.put("sweat", `translate(${f(-52 - 22 * drip)} ${f(-128 + 20 * drip * drip)})`, up * (1 - drip));
    api.show("wind", down > 0.2);
    api.put("wind", `translate(${f(BIKE_X - 150 - ((t * 90) % 36))} ${f(GROUND - (hr + hf) / 2 - 104)})`, down * 0.9);

    // feet ride the pedals; on the way down they come off and stick out
    const foot = (hipX: number, a: number) => {
      const dx = (HUB.x + a * ax - (SEAT.x + (hipX - 225) * SCALE)) / SCALE;
      const dy = (HUB.y + a * ay - 3 - SEAT.y) / SCALE;
      return { swing: (Math.asin(Math.max(-0.9, Math.min(0.9, dx / 109))) * 180) / Math.PI, lift: -dy };
    };
    const l = foot(203, 1);
    const r = foot(250, -1);
    const mix = (a: number, b: number) => a + (b - a) * down;

    api.fig({
      x: SEAT.x,
      y: SEAT.y,
      scale: SCALE,
      held: "prop",
      // the bar belongs to the bicycle: it stays where the frame ends, not where things are held
      heldX: -HOLD.x,
      heldY: -HOLD.y,
      hand2: true,
      hand2X: 452,
      hand2Y: 300,
      hand2Rot: -12,
      legL: mix(l.swing, -34),
      legR: mix(r.swing, 40),
      liftL: mix(l.lift, 26),
      liftR: mix(r.lift, 30),
      squash: 1 - up * 0.03,
      eye: down > 0.5 ? "happy" : "open",
      eye2: down > 0.5 ? "happy" : up > 0.4 ? "wink" : "open",
      blink: bump(t, 1.2, 1.36) + bump(t, 3.1, 3.26),
      lookX: 0.5,
      lookY: -0.3 * up,
      mouth: down > 0.5 ? "open" : up > 0.4 ? "flat" : "smile",
      sparks: 1 + down * 0.45,
      sparksRot: down * (10 + 6 * Math.sin(t * 14)),
    });
  },
};
