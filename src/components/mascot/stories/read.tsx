"use client";

/** A quiet read: opens a book, follows the lines, turns pages, gets an idea, closes it again. */
import { MascotFigure } from "../figure";
import { bump, during, easeOut, span } from "../motion";
import { C, GROUND, Ground, SIZE, f, type Story } from "./kit";

const T = 15;
const X = 300;
const FLIPS = [4.4, 6.4, 8.4, 11.6];

function Book() {
  return (
    <g transform="translate(116 305) rotate(-8)">
      <g data-s="closed">
        <rect x="-62" y="-78" width="124" height="156" rx="9" fill={C.skyDeep} />
        <rect x="52" y="-72" width="7" height="144" rx="2" fill={C.white} />
        <rect x="-40" y="-50" width="74" height="30" rx="5" fill={C.white} />
        <path d="M-26 -35H20" stroke={C.n300} strokeWidth="5" strokeLinecap="round" />
        <path d="M22 78V108L31 99L40 108V78Z" fill={C.lime} />
      </g>
      <g data-s="open">
        <rect x="-121" y="-70" width="242" height="150" rx="10" fill={C.skyDeep} />
        <path d="M0 -62C-30 -74 -80 -74 -112 -66V68C-80 60 -30 60 0 72Z" fill={C.white} />
        <path d="M0 -62C30 -74 80 -74 112 -66V68C80 60 30 60 0 72Z" fill={C.white} />
        <path d="M-94 -42Q-55 -50 -18 -42M-94 -18Q-55 -26 -18 -18M-94 6Q-55 -2 -18 6M-94 30Q-62 23 -40 26" stroke={C.n300} strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M18 -42Q55 -50 94 -42M18 -18Q55 -26 94 -18M18 6Q55 -2 94 6" stroke={C.n300} strokeWidth="5" strokeLinecap="round" fill="none" />
        <g data-s="page">
          <path d="M0 -62C30 -74 80 -74 112 -66V68C80 60 30 60 0 72Z" fill={C.n50} stroke={C.n200} strokeWidth="2" />
        </g>
        <path d="M0 -62V72" stroke={C.n200} strokeWidth="3" />
      </g>
    </g>
  );
}

export const read: Story = {
  id: "read",
  label: "น้อง Edity เปิดหนังสืออ่าน พลิกหน้า แล้วได้ไอเดีย",
  length: T,
  still: 5.6,
  Scene: () => (
    <>
      {/* a floor lamp and its pool of light */}
      <path d="M456 132L372 296H548Z" fill={C.limeTint} />
      <path d={`M456 ${GROUND}V124`} stroke={C.n300} strokeWidth="5" strokeLinecap="round" />
      <path d={`M430 ${GROUND}H482`} stroke={C.n300} strokeWidth="6" strokeLinecap="round" />
      <path d="M428 132L440 96H472L484 132Z" fill={C.sky} />
      <Ground />
      {/* the pile still to read */}
      <g transform={`translate(142 ${GROUND})`}>
        <rect x="-44" y="-16" width="88" height="16" rx="4" fill={C.skyDeep} />
        <rect x="-36" y="-12" width="60" height="6" rx="2" fill={C.white} />
        <rect x="-36" y="-31" width="78" height="15" rx="4" fill={C.lime} />
        <rect x="-42" y="-46" width="70" height="15" rx="4" fill={C.sky} />
        <rect x="-34" y="-42" width="40" height="6" rx="2" fill={C.white} />
      </g>
      <MascotFigure pose={{ x: X, y: GROUND, scale: SIZE, shadow: 1, held: "prop" }} held={<Book />} />
    </>
  ),
  frame: (t, api) => {
    const opening = span(t, 1.6, 2.4, easeOut);
    const closing = span(t, 12.4, 13.1, easeOut);
    const isOpen = t >= 1.9 && t < 12.75;
    const reading = during(t, 2.6, 12.2, 0.35);
    const aha = during(t, 9.5, 11, 0.2);
    const hop = bump(t, 9.55, 10.1);
    // the eyes follow a line of text, then jump back to the start of the next one
    const line = ((t - 2.6) % 1.5) / 1.5;
    const scan = -0.75 + 1.1 * Math.min(1, line / 0.82);

    api.show("closed", !isOpen);
    api.show("open", isOpen);
    api.put("closed", `scale(${f(isOpen ? 1 : t < 6 ? 1 + opening * 0.5 : 1.25 - closing * 0.25)} 1)`);
    api.put("open", `scale(${f(t < 6 ? 0.45 + 0.55 * opening : 1 - 0.5 * closing)} 1)`);
    let turn = 1;
    for (const at of FLIPS) if (t >= at && t < at + 0.55) turn = Math.cos(((t - at) / 0.55) * Math.PI);
    api.put("page", `scale(${f(turn)} 1)`);

    api.fig({
      x: X,
      y: GROUND,
      scale: SIZE,
      shadow: 1,
      hop: hop * 16,
      squash: 1 - bump(t, 10.05, 10.25) * 0.05,
      bodyY: Math.sin(t * 1.5) * 1.6,
      bodyRot: -1.5 * reading * (1 - aha),
      held: "prop",
      // held low, so the face stays clear of the pages
      heldX: -8,
      heldY: 66 - 8 * bump(t, 13, 15) - hop * 10,
      heldRot: aha * 5,
      hand: true,
      handX: isOpen ? -34 : 22,
      handY: isOpen ? 46 : 40,
      hand2: isOpen,
      hand2X: 186,
      hand2Y: 376,
      eye: aha > 0.5 ? "happy" : "open",
      eye2: aha > 0.5 ? "happy" : t > 13.6 && t < 14.4 ? "wink" : "open",
      blink: bump(t, 0.7, 0.86) + bump(t, 5.9, 6.06) + bump(t, 14, 14.16),
      lookX: reading * (1 - aha) * scan,
      lookY: reading * (1 - aha) * 0.85,
      mouth: aha > 0.5 ? "open" : reading > 0.5 && t > 11 ? "smile" : reading > 0.5 ? "flat" : "smile",
      sparks: 1 + aha * 0.5,
      sparksRot: aha * 10,
    });
  },
};
