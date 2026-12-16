"use client";

/** Shooting a product clip: a short countdown, the take itself, and a look at the result. */
import { MascotFigure } from "../figure";
import { bump, during, easeOut, span } from "../motion";
import { C, GROUND, Ground, SIZE, f, type Story } from "./kit";

const T = 15;
const X = 236;
const REC = { from: 3.4, to: 10.4 };
const PHONE = { x: 470, y: 96, w: 62, h: 112 };

function Product() {
  return (
    <g transform="translate(116 304) rotate(-8)">
      <rect x="-34" y="-104" width="68" height="30" rx="8" fill={C.ink} />
      <rect x="-54" y="-78" width="108" height="164" rx="22" fill={C.white} stroke="#D9ECFA" strokeWidth="2" />
      <rect x="-54" y="-30" width="108" height="72" fill={C.lime} />
      <circle cx="0" cy="6" r="20" fill={C.white} />
      <path d="M-7 -4L11 6L-7 16Z" fill={C.sky} />
    </g>
  );
}

export const filming: Story = {
  id: "filming",
  label: "น้อง Edity ตั้งมือถือถ่ายคลิปรีวิวสินค้า",
  length: T,
  still: 6.1,
  Scene: () => (
    <>
      <Ground />
      {/* a shelf behind, so the frame is not bare */}
      <path d="M60 212H168" stroke={C.n200} strokeWidth="5" strokeLinecap="round" />
      <rect x="76" y="176" width="22" height="34" rx="6" fill={C.noteSky} />
      <rect x="106" y="188" width="30" height="22" rx="5" fill={C.limeTint} />
      <circle cx="150" cy="198" r="11" fill={C.n100} />
      {/* tripod and phone */}
      <path d={`M${PHONE.x + PHONE.w / 2} 214L${PHONE.x - 6} ${GROUND}M${PHONE.x + PHONE.w / 2} 214L${PHONE.x + PHONE.w + 6} ${GROUND}M${PHONE.x + PHONE.w / 2} 208V${GROUND - 6}`} stroke={C.n400} strokeWidth="5" strokeLinecap="round" />
      <rect x={PHONE.x + PHONE.w / 2 - 12} y="204" width="24" height="12" rx="4" fill={C.n700} />
      <rect x={PHONE.x - 5} y={PHONE.y - 5} width={PHONE.w + 10} height={PHONE.h + 10} rx="12" fill={C.n900} />
      <clipPath id="fm-screen">
        <rect x={PHONE.x} y={PHONE.y} width={PHONE.w} height={PHONE.h} rx="7" />
      </clipPath>
      <g clipPath="url(#fm-screen)">
        <rect x={PHONE.x} y={PHONE.y} width={PHONE.w} height={PHONE.h} fill={C.skyTint} />
        {/* what the phone sees: a small version of the take */}
        <g data-s="view" transform={`translate(${PHONE.x + PHONE.w / 2 + 5} ${PHONE.y + PHONE.h - 26})`}>
          <circle r="21" fill={C.sky} />
          <circle cx="2" cy="-5" r="4" fill={C.white} />
          <circle cx="3" cy="-5" r="2.2" fill={C.ink} />
          <rect data-s="mini" x="-30" y="-6" width="15" height="24" rx="4" fill={C.white} stroke={C.lime} strokeWidth="3" />
        </g>
        <g data-s="saved">
          <rect x={PHONE.x} y={PHONE.y} width={PHONE.w} height={PHONE.h} fill={C.n900} opacity="0.55" />
          <circle cx={PHONE.x + PHONE.w / 2} cy={PHONE.y + PHONE.h / 2} r="17" fill={C.white} />
          <path d={`M${PHONE.x + PHONE.w / 2 - 5} ${PHONE.y + PHONE.h / 2 - 9}L${PHONE.x + PHONE.w / 2 + 10} ${PHONE.y + PHONE.h / 2}L${PHONE.x + PHONE.w / 2 - 5} ${PHONE.y + PHONE.h / 2 + 9}Z`} fill={C.sky} />
        </g>
        <circle data-s="rec" cx={PHONE.x + 12} cy={PHONE.y + 13} r="5" fill={C.rec} />
      </g>
      {/* three lamps count the take in */}
      {[0, 1, 2].map((i) => (
        <circle key={i} data-s={`count${i}`} cx={PHONE.x + 11 + i * 20} cy={PHONE.y - 24} r="6" fill={C.lime} />
      ))}
      <MascotFigure pose={{ x: X, y: GROUND, scale: SIZE, shadow: 1, held: "prop" }} held={<Product />} />
    </>
  ),
  frame: (t, api) => {
    const rec = t >= REC.from && t < REC.to;
    const show = span(t, 3.6, 4.6, easeOut) * (1 - span(t, 9.6, 10.4));
    const wave = rec ? Math.sin((t - REC.from) * 2.2) : 0;
    const talking = rec && Math.floor(t * 3.2) % 2 === 0;
    const saved = during(t, 10.9, 14.2, 0.3);
    const hop = bump(t, 11.2, 11.75) + bump(t, 11.9, 12.4) * 0.7;
    const pop = bump(t, 6.2, 7.2);

    for (let i = 0; i < 3; i++) {
      const lit = t > 1.4 && t < 1.9 + i * 0.5;
      api.show(`count${i}`, lit);
    }
    api.show("rec", rec);
    api.put("rec", "", 0.45 + 0.55 * (Math.floor(t * 2) % 2));
    api.put("view", `translate(${PHONE.x + PHONE.w / 2 + 5} ${f(PHONE.y + PHONE.h - 26 - hop * 4)})`);
    api.put("mini", `translate(0 ${f(-9 * show)})`);
    api.show("saved", saved > 0.01);
    api.put("saved", "", saved);

    api.fig({
      x: X,
      y: GROUND,
      scale: SIZE,
      shadow: 1,
      hop: hop * 20,
      squash: 1 - (bump(t, 11.72, 11.9) + bump(t, 12.38, 12.54)) * 0.05,
      bodyY: Math.sin(t * 1.7) * 1.6,
      bodyRot: wave * 1.4,
      held: "prop",
      heldY: -54 * show - hop * 14,
      heldX: -10 - 12 * show,
      heldRot: show * (6 + wave * 7),
      handY: -54 * show - hop * 14,
      hand: true,
      handX: 4 - 12 * show,
      eye: saved > 0.5 ? "happy" : "open",
      eye2: saved > 0.5 ? "happy" : t > 5.1 && t < 5.8 ? "wink" : "open",
      blink: bump(t, 0.6, 0.76) + bump(t, 8.1, 8.26) + bump(t, 14.5, 14.66),
      lookX: 0.85 * during(t, 0.9, 14.3, 0.3),
      lookY: -0.25 * during(t, 0.9, 14.3, 0.3),
      mouth: saved > 0.5 ? "open" : talking ? "open" : t > 1.4 && t < 3.3 ? "o" : "smile",
      sparks: 1 + pop * 0.45 + saved * 0.3,
      sparksRot: pop * 12,
    });
  },
};
