"use client";

/** A round of a jumping game: starts it up, clears the blocks, reaches the flag and celebrates. */
import { MascotFigure } from "../figure";
import { bump, during, easeOut, span } from "../motion";
import { C, GROUND, Ground, SIZE, f, type Story } from "./kit";

const T = 16;
const X = 214;
/** the screen's inside, in the scene */
const SCR = { x: 388, y: 128, w: 168, h: 104 };
const FLOOR = SCR.h - 22;
const RUNNER = 40;
/** when each block reaches the runner; the last one is a pair */
const JUMPS = [3.4, 5, 6.6, 8.5];
const SPEED = 62;
const WIN = 10.4;

function Pad() {
  return (
    <g transform="translate(250 392)">
      <path d="M-86 -30H86C104 -30 112 -14 110 10C108 32 96 44 82 44C66 44 60 22 44 22H-44C-60 22 -66 44 -82 44C-96 44 -108 32 -110 10C-112 -14 -104 -30 -86 -30Z" fill={C.white} stroke="#D9ECFA" strokeWidth="2" />
      <path d="M-70 -12V12M-82 0H-58" stroke={C.ink} strokeWidth="9" strokeLinecap="round" />
      <circle data-s="btnA" cx="60" cy="6" r="9" fill={C.sky} />
      <circle cx="80" cy="-10" r="9" fill={C.lime} />
    </g>
  );
}

export const gamepad: Story = {
  id: "gamepad",
  label: "น้อง Edity เล่นเกมกระโดดข้ามสิ่งกีดขวางจนถึงเส้นชัย",
  length: T,
  still: 6.75,
  Scene: () => (
    <>
      <Ground />
      {/* a low table and the screen on it */}
      <path d={`M402 ${GROUND}V268M542 ${GROUND}V268`} stroke={C.n300} strokeWidth="5" strokeLinecap="round" />
      <rect x="380" y="258" width="184" height="12" rx="6" fill={C.n300} />
      <path d="M458 258V244H486V258Z" fill={C.n400} />
      <rect x={SCR.x - 9} y={SCR.y - 9} width={SCR.w + 18} height={SCR.h + 18} rx="14" fill={C.n900} />
      <clipPath id="gp-screen">
        <rect x="0" y="0" width={SCR.w} height={SCR.h} rx="6" />
      </clipPath>
      <g transform={`translate(${SCR.x} ${SCR.y})`} clipPath="url(#gp-screen)">
        <rect width={SCR.w} height={SCR.h} fill={C.n700} />
        <g data-s="game">
          <rect width={SCR.w} height={SCR.h} fill={C.skyTint} />
          <rect data-s="hills" x="-200" y={FLOOR - 26} width="600" height="26" fill={C.noteSky} />
          <rect y={FLOOR} width={SCR.w} height="22" fill={C.skyDeep} />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} data-s={`block${i}`} x="-7" y="-16" width="14" height="16" rx="3" fill={C.limeDeep} />
          ))}
          <g data-s="flag">
            <path d="M0 0V-46" stroke={C.n900} strokeWidth="3" strokeLinecap="round" />
            <path d="M2 -46L26 -38L2 -30Z" fill={C.lime} />
          </g>
          <g data-s="runner">
            <rect x="-9" y="-18" width="18" height="18" rx="6" fill={C.sky} />
            <circle cx="3" cy="-11" r="2.2" fill={C.ink} />
          </g>
          <g data-s="won">
            <rect width={SCR.w} height={SCR.h} fill={C.limeTint} />
            <path d={`M${SCR.w / 2 - 6} ${SCR.h / 2 + 26}V${SCR.h / 2 - 28}`} stroke={C.n900} strokeWidth="4" strokeLinecap="round" />
            <path d={`M${SCR.w / 2 - 3} ${SCR.h / 2 - 28}L${SCR.w / 2 + 34} ${SCR.h / 2 - 15}L${SCR.w / 2 - 3} ${SCR.h / 2 - 2}Z`} fill={C.limeDeep} />
          </g>
        </g>
        <path data-s="start" d={`M${SCR.w / 2 - 9} ${SCR.h / 2 - 13}L${SCR.w / 2 + 13} ${SCR.h / 2}L${SCR.w / 2 - 9} ${SCR.h / 2 + 13}Z`} fill={C.n400} />
      </g>
      <MascotFigure pose={{ x: X, y: GROUND, scale: SIZE, shadow: 1, held: "prop", hand2: true }} held={<Pad />} />
    </>
  ),
  frame: (t, api) => {
    const on = span(t, 1.5, 2.1, easeOut) * (1 - span(t, 14.3, 15.1));
    const playing = t > 2.1 && t < WIN;
    const won = during(t, WIN, 14.3, 0.3);
    // the world scrolls under the runner while the round is on
    const world = SPEED * Math.max(0, Math.min(t, WIN) - 2.1);

    let jump = 0;
    let press = bump(t, 1.35, 1.6);
    for (const at of JUMPS) {
      jump += bump(t, at - 0.34, at + 0.34);
      press += bump(t, at - 0.4, at - 0.18);
    }
    // the last block is a pair, so a second hop straight after
    jump += bump(t, 8.86, 9.5);
    press += bump(t, 8.8, 9.02);

    api.put("game", "", on);
    api.show("start", on < 0.5);
    api.put("hills", `translate(${f(-((world * 0.35) % 200))} 0)`);
    const blocks = [...JUMPS, 9.18];
    blocks.forEach((at, i) => {
      api.put(`block${i}`, `translate(${f(RUNNER + SPEED * (at - 2.1) - world)} ${FLOOR})`);
    });
    api.put("flag", `translate(${f(RUNNER + 22 + SPEED * (WIN - 2.1) - world)} ${FLOOR})`);
    api.put("runner", `translate(${RUNNER} ${f(FLOOR - jump * 30 - bump(t, WIN + 0.1, WIN + 0.6) * 14)})`);
    api.show("won", won > 0.01);
    api.put("won", "", span(t, WIN + 0.7, WIN + 1.1) * won);
    api.put("btnA", `translate(0 ${f(press * 3)})`);

    const hop = bump(t, WIN + 0.8, WIN + 1.35) + bump(t, WIN + 1.5, WIN + 2) * 0.75;
    const tense = during(t, 8, 9.5, 0.15);
    const lean = playing ? Math.sin(t * 2.1) * 1.6 + jump * -2.5 : 0;

    api.fig({
      x: X,
      y: GROUND,
      scale: SIZE,
      shadow: 1,
      hop: hop * 22,
      squash: 1 - (bump(t, WIN + 1.32, WIN + 1.5) + bump(t, WIN + 1.98, WIN + 2.14)) * 0.05,
      bodyY: Math.sin(t * 1.7) * 1.4 - jump * 3,
      bodyRot: lean,
      held: "prop",
      heldY: -hop * 26,
      heldRot: lean * 1.5,
      handX: 132,
      handY: 62 - hop * 26,
      hand2: true,
      hand2X: 348,
      hand2Y: 396 - hop * 26 + press * 4,
      eye: won > 0.5 ? "happy" : "open",
      eye2: won > 0.5 ? "happy" : t > 1.2 && t < 15 ? "open" : "wink",
      blink: bump(t, 0.5, 0.66) + bump(t, 4.2, 4.36) + bump(t, 15.3, 15.46),
      lookX: t > 1.2 && t < 14.8 ? 0.9 : 0,
      lookY: playing ? -0.15 - jump * 0.35 : 0,
      mouth: won > 0.5 ? "open" : tense > 0.5 ? "o" : playing ? "flat" : "smile",
      sparks: 1 + won * 0.5,
      sparksRot: won * 12,
    });
  },
};
