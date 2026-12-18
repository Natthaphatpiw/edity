"use client";

import { useState, type CSSProperties } from "react";

/** a letter with the marks that stand on it, and the second it is typed at */
type Key = readonly [letter: string, at: number];

const TODAY: readonly Key[] = [["วั", 0.4], ["น", 0.5], ["นี้", 0.62]];
const WHAT: readonly Key[] = [["อ", 0.75], ["ะ", 0.84], ["ไ", 0.93], ["ร", 1.04], ["ดี", 1.15]];
const CUT_CLIPS: readonly Key[] = [["ตั", 3.05], ["ด", 3.15], ["ค", 3.27], ["ลิ", 3.36], ["ป", 3.47]];
/** the caret leaves the line for the scissors, comes back in the gap, and goes when all is said */
const LEAVES = 1.7;
const BACK = 2.75;
const ENDS = 5;

/** true once it has played to its end since the site was opened: after that the line just stands there */
let played = false;

/**
 * "วันนี้อะไรดี" is typed, the scissors cut it in two, and "ตัดคลิป" is typed into the gap. All of it is
 * CSS (`.headline` in globals.css) that ends on the plain line, so it starts with the first paint and the
 * line is whole without scripts or under reduced motion. Every letter stands where it will end from the
 * start and only transforms and opacity change: nothing under the line moves.
 */
export function Headline({ className }: { className?: string }) {
  // said in state too: Next keeps this page while another one is open, and showing it again would start it over
  const [plays, setPlays] = useState(() => !played);
  return (
    <h1 className={className}>
      <span className="sr-only">วันนี้ตัดคลิปอะไรดี</span>
      <span
        aria-hidden
        className="headline"
        data-plays={plays || undefined}
        onAnimationEnd={(e) => {
          if (e.currentTarget.getAnimations({ subtree: true }).length) return;
          played = true;
          setPlays(false);
        }}
      >
        <span className="headline-left" style={{ "--tilt": "-3deg" } as CSSProperties}>
          <span className="headline-key" style={time(0, TODAY[0][1])} />
          <Typed keys={TODAY} until={WHAT[0][1]} />
        </span>
        <span className="headline-gap">
          <span className="headline-key" style={time(BACK, CUT_CLIPS[0][1])} />
          <Typed keys={CUT_CLIPS} until={ENDS} />
          {/* as wide as the gap, so moving it by its own width opens and closes the gap */}
          <span className="headline-slide">
            <span className="headline-right" style={{ "--tilt": "3deg" } as CSSProperties}>
              <Typed keys={WHAT} until={LEAVES} />
            </span>
          </span>
          <Scissors />
        </span>
      </span>
    </h1>
  );
}

/** seen from `at`, with the caret behind it until `until`: the caret blinks once a second, so seconds are blinks */
const time = (at: number, until: number) => ({ "--at": `${at}s`, "--for": (until - at).toFixed(2) }) as CSSProperties;

function Typed({ keys, until }: { keys: readonly Key[]; until: number }) {
  return keys.map(([letter, at], i) => (
    <span key={i} className="headline-key" style={time(at, keys[i + 1]?.[1] ?? until)}>
      {letter}
    </span>
  ));
}

/** shut, pointing down, with the pivot at 0 0: each half turns on it, so the rings stay side by side */
function Scissors() {
  return (
    <svg viewBox="-16 -16 32 32" focusable="false" className="headline-scissors" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {[1, -1].map((side) => (
        <g key={side} className="headline-blade" style={{ "--open": `${side * 24}deg` } as CSSProperties}>
          <path d="M0 0V13.5" stroke="var(--ink)" strokeWidth="5" />
          <path d="M0 0V13.5" stroke="#fff" strokeWidth="2.2" />
          <path d={`M0 0.5C0 -2.5 ${side * 1.6} -3.6 ${side * 3} -5`} stroke="var(--ink)" strokeWidth="3.6" />
          <circle cx={side * 5.6} cy="-9.4" r="4.1" stroke="var(--ink)" strokeWidth="3.2" />
        </g>
      ))}
    </svg>
  );
}
