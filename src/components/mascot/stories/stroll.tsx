"use client";

/** A walk outside: a butterfly comes by, rests on น้อง Edity's head for a moment, and flies on. */
import { MascotFigure } from "../figure";
import { STRIDE, bump, clamp01, during, easeInOut, lerp, span, walkCycle } from "../motion";
import { C, Cloud, GROUND, Ground, SIZE, Tuft, f, wrap, type Story } from "./kit";

const T = 16;
const X = 250;
/** eleven full strides per loop, so the walk meets itself at the seam */
const OMEGA = (2 * Math.PI * 11) / 10;
const PERIOD = STRIDE * SIZE * OMEGA * 10;
const PERCH = { x: 250, y: 143 };

/** how much it is walking (0…1) and the seconds walked so far */
function walked(t: number) {
  if (t <= 5) return { a: 1, w: t };
  if (t <= 6) return { a: 6 - t, w: 5 + (t - 5) - (t - 5) ** 2 / 2 };
  if (t <= 11) return { a: 0, w: 5.5 };
  if (t <= 12) return { a: t - 11, w: 5.5 + (t - 11) ** 2 / 2 };
  return { a: 1, w: 6 + (t - 12) };
}

function butterfly(t: number) {
  const hover = { x: 262 + 30 * Math.cos(2.4 * t), y: 110 + 13 * Math.sin(3.3 * t) };
  const k = span(t, 2.4, 5.8, easeInOut);
  let x = lerp(700, hover.x, k);
  let y = lerp(84, hover.y, k) + (1 - k) * 12 * Math.sin(5 * t);
  const land = span(t, 6.5, 7.5);
  x = lerp(x, PERCH.x, land);
  y = lerp(y, PERCH.y, land);
  if (t > 10) {
    const e = span(t, 10, 12.8, (v) => v * v);
    x = PERCH.x + 470 * e;
    y = PERCH.y - 96 * Math.sqrt(e) + 10 * Math.sin(9 * t) * clamp01(e * 6);
  }
  const perched = t > 7.5 && t < 10;
  return { x, y, perched, here: t > 2.4 && t < 12.8 };
}

export const stroll: Story = {
  id: "stroll",
  label: "น้อง Edity เดินเล่น มีผีเสื้อบินมาเกาะบนหัว",
  length: T,
  still: 8.8,
  Scene: () => (
    <>
      <Cloud name="cloud1" w={86} />
      <Cloud name="cloud2" w={58} />
      <Ground />
      <Tuft name="tuft1" />
      <Tuft name="tuft2" />
      <Tuft name="tuft3" />
      <g data-s="flower">
        <path d="M0 0V-26" stroke={C.limeDeep} strokeWidth="3" strokeLinecap="round" />
        <path d="M0 -10Q9 -15 11 -8Q5 -6 0 -10Z" fill={C.lime} />
        <g transform="translate(0 -30)">
          {[0, 72, 144, 216, 288].map((r) => (
            <ellipse key={r} cx="0" cy="-7" rx="4.6" ry="6.5" transform={`rotate(${r})`} fill={C.sky} />
          ))}
          <circle r="3.6" fill={C.white} />
        </g>
      </g>
      <ellipse data-s="pebble" rx="9" ry="4.5" fill={C.n200} />
      <MascotFigure pose={{ x: X, y: GROUND, scale: SIZE, shadow: 1 }} />
      <g data-s="bfly">
        <g data-s="wingL">
          <path d="M0 0C-5 -13 -17 -15 -19 -6C-20 1 -10 5 0 0Z" fill={C.lime} />
          <path d="M0 1C-6 4 -13 6 -12 11C-10 15 -3 11 0 1Z" fill={C.sky} />
        </g>
        <g data-s="wingR">
          <path d="M0 0C5 -13 17 -15 19 -6C20 1 10 5 0 0Z" fill={C.lime} />
          <path d="M0 1C6 4 13 6 12 11C10 15 3 11 0 1Z" fill={C.sky} />
        </g>
        <path d="M0 -5V8" stroke={C.ink} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </>
  ),
  frame: (t, api) => {
    const { a, w } = walked(t);
    const phase = OMEGA * w;
    const scrolled = STRIDE * SIZE * phase;
    const b = butterfly(t);
    const hop = bump(t, 10.25, 10.85);
    const land = bump(t, 10.8, 11);
    const watching = during(t, 4.6, 11, 0.4);
    const smiling = t > 8.3 && t < 9.7;

    api.fig({
      ...walkCycle(phase, a),
      x: X,
      y: GROUND,
      scale: SIZE,
      shadow: 1,
      hop: hop * 20,
      squash: 1 - land * 0.06,
      eye: smiling ? "happy" : "open",
      eye2: smiling ? "happy" : t > 5.2 && t < 10.9 ? "open" : "wink",
      blink: bump(t, 1.6, 1.76) + bump(t, 6.9, 7.06) + bump(t, 13.4, 13.56),
      lookX: watching * Math.max(-1, Math.min(1, (b.x - 259) / 110)),
      lookY: watching * Math.max(-1, Math.min(1, (b.y - 200) / 70)),
      mouth: hop > 0.05 ? "open" : t > 5.9 && t < 7.5 ? "o" : "smile",
      sparks: 1 + bump(t, 7.5, 7.95) * 0.35 + hop * 0.3,
    });

    api.put("tuft1", `translate(${f(wrap(70, scrolled, PERIOD))} ${GROUND})`);
    api.put("tuft2", `translate(${f(wrap(228, scrolled, PERIOD))} ${GROUND}) scale(0.8)`);
    api.put("tuft3", `translate(${f(wrap(372, scrolled, PERIOD))} ${GROUND}) scale(1.1)`);
    api.put("flower", `translate(${f(wrap(150, scrolled, PERIOD))} ${GROUND})`);
    api.put("pebble", `translate(${f(wrap(440, scrolled, PERIOD))} ${GROUND - 2})`);
    api.put("cloud1", `translate(${f(96 + 7 * Math.sin((2 * Math.PI * t) / T))} 54)`);
    api.put("cloud2", `translate(${f(452 - 9 * Math.sin((2 * Math.PI * t) / T))} 92)`);

    api.show("bfly", b.here);
    if (b.here) {
      const flap = b.perched ? 0.55 + 0.4 * Math.sin(2.6 * t) : Math.abs(Math.sin(15 * t));
      api.put("bfly", `translate(${f(b.x)} ${f(b.y)})`);
      api.put("wingL", `scale(${f(0.25 + 0.75 * flap)} 1)`);
      api.put("wingR", `scale(${f(0.25 + 0.75 * flap)} 1)`);
    }
  },
};
