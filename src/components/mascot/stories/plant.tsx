"use client";

/** Waters a seedling, waits, and it grows into a flower. */
import { MascotFigure } from "../figure";
import { bump, during, easeInOut, easeOut, span } from "../motion";
import { C, GROUND, Ground, SIZE, f, type Story } from "./kit";

const T = 16;
const X = 384;
const POT = 258;
/** the spout's tip while pouring, in the scene */
const TIP = { x: 262, y: 236 };

function Can() {
  return (
    <g transform="translate(120 318)">
      <path d="M-56 8L-150 -52" stroke={C.skyDeep} strokeWidth="17" strokeLinecap="round" />
      <path d="M-178 -78L-138 -34L-158 -22L-190 -62Z" fill={C.skyDeep} />
      <path d="M62 -40C116 -46 116 40 62 34" stroke={C.skyDeep} strokeWidth="13" fill="none" strokeLinecap="round" />
      <rect x="-68" y="-58" width="136" height="120" rx="18" fill={C.skyDeep} />
      <rect x="-68" y="-18" width="136" height="28" fill={C.lime} />
      <rect x="-50" y="-44" width="12" height="18" rx="6" fill={C.white} opacity="0.55" />
    </g>
  );
}

export const plant: Story = {
  id: "plant",
  label: "น้อง Edity รดน้ำต้นกล้า แล้วต้นไม้ก็โตจนออกดอก",
  length: T,
  still: 13.2,
  cut: true,
  Scene: () => (
    <>
      <circle cx="96" cy="78" r="24" fill={C.limeTint} />
      <Ground />
      <g transform={`translate(${POT} ${GROUND})`}>
        {/* the plant, growing from the soil at y = -44 */}
        <g transform="translate(0 -44)">
          <g data-s="stem">
            <path d="M0 0C-5 -28 6 -52 0 -84" stroke={C.limeDeep} strokeWidth="5" strokeLinecap="round" fill="none" />
          </g>
          <g data-s="leafL">
            <path d="M0 0C-16 -18 -38 -14 -44 -2C-30 8 -12 8 0 0Z" fill={C.lime} />
          </g>
          <g data-s="leafR">
            <path d="M0 0C16 -18 38 -14 44 -2C30 8 12 8 0 0Z" fill={C.lime} />
          </g>
          <g data-s="bloom">
            {[0, 60, 120, 180, 240, 300].map((r) => (
              <ellipse key={r} cx="0" cy="-15" rx="9" ry="13" transform={`rotate(${r})`} fill={C.sky} />
            ))}
            <circle r="8" fill={C.white} />
          </g>
        </g>
        <path d="M-30 -46H30L23 0H-23Z" fill={C.sky} />
        <rect x="-36" y="-54" width="72" height="14" rx="5" fill={C.skyDeep} />
      </g>
      {[0, 1, 2].map((i) => (
        <path key={i} data-s={`drop${i}`} d="M0 -8C5 -1 6 3 0 6C-6 3 -5 -1 0 -8Z" fill={C.sky} />
      ))}
      <MascotFigure pose={{ x: X, y: GROUND, scale: SIZE, shadow: 1, held: "prop" }} held={<Can />} />
    </>
  ),
  frame: (t, api) => {
    const pour = span(t, 1.8, 2.6, easeInOut) * (1 - span(t, 6.4, 7.2, easeInOut));
    const raining = t > 2.5 && t < 6.5;
    const grow = span(t, 6.2, 9.6, easeInOut);
    const leaves = span(t, 8.2, 10.2, easeOut);
    const bloom = span(t, 10.8, 12, easeOut);
    const joy = during(t, 11.6, 14.6, 0.25);
    const hop = bump(t, 11.7, 12.25) + bump(t, 12.4, 12.9) * 0.7;
    const top = -(14 + 70 * grow);

    api.put("stem", `scale(1 ${f(0.17 + 0.83 * grow)})`);
    api.put("leafL", `translate(0 ${f(top * 0.45)}) rotate(${f(26 - 20 * leaves)}) scale(${f(0.28 + 0.72 * leaves)})`);
    api.put("leafR", `translate(0 ${f(top * 0.72)}) rotate(${f(-26 + 20 * leaves)}) scale(${f(0.22 + 0.68 * leaves)})`);
    api.show("bloom", bloom > 0.01);
    api.put("bloom", `translate(0 ${f(top - 2)}) rotate(${f(40 * (1 - bloom))}) scale(${f(bloom)})`);

    for (let i = 0; i < 3; i++) {
      const u = (((t - 2.5) / 0.75 + i / 3) % 1 + 1) % 1;
      api.show(`drop${i}`, raining);
      api.put(`drop${i}`, `translate(${f(TIP.x - 5 * u)} ${f(TIP.y + (GROUND - 52 - TIP.y) * u * u)})`, Math.min(1, u * 6) * (u > 0.9 ? (1 - u) * 10 : 1));
    }

    api.fig({
      x: X,
      y: GROUND,
      scale: SIZE,
      shadow: 1,
      hop: hop * 20,
      squash: 1 - (bump(t, 12.22, 12.4) + bump(t, 12.88, 13.04)) * 0.05,
      bodyY: Math.sin(t * 1.6) * 1.6,
      bodyRot: -3 * pour,
      held: "prop",
      heldRot: -24 * pour - 6 * hop,
      heldY: 14 - 58 * pour - 10 * hop,
      heldX: -14 - 50 * pour,
      hand: true,
      handX: -14 - 50 * pour,
      handRot: -20 * pour,
      handY: 14 - 50 * pour - 10 * hop,
      eye: joy > 0.5 ? "happy" : "open",
      eye2: joy > 0.5 ? "happy" : "open",
      blink: bump(t, 1, 1.16) + bump(t, 7.6, 7.76) + bump(t, 15, 15.16),
      lookX: -0.85 * (1 - joy),
      lookY: (0.75 - 0.55 * grow) * (1 - joy),
      mouth: joy > 0.5 ? "open" : t > 9.8 && t < 11.6 ? "o" : "smile",
      sparks: 1 + joy * 0.45,
      sparksRot: joy * 12,
    });
  },
};
