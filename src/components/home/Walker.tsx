"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/util/format";
import { useStored } from "@/lib/util/use-stored";
import { actionPose } from "@/components/mascot/Mascot";
import { MascotFigure, PICTURE, applyPose } from "@/components/mascot/figure";
import { STRIDE, useClock, useReducedMotion, walkCycle } from "@/components/mascot/motion";
import { planWalk, stepTo, type Dir, type Stretch } from "@/components/mascot/walk";

/** radians of the walk a second: an easy stroll */
const PACE = 4.6;
/** the furthest the picture reaches from between the feet, whichever way it faces */
const HALF = Math.max(-PICTURE.x, PICTURE.x + PICTURE.w);

/**
 * น้อง Edity walks along the top edge of the card under it: the bottom of this box is the ground.
 * A press makes it stop and stay, another lets it walk. It stands still for readers who asked for
 * less motion, and takes no work while nobody sees it.
 */
export function Walker({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const reduced = useReducedMotion();
  const [stored, store] = useStored("edity:home-edity", "walks", ["walks", "stands"]);
  const told = stored === "stands";
  const [seen, setSeen] = useState(false);
  const [settled, setSettled] = useState(false);
  /** x is counted from the middle of the box, in px */
  const now = useRef({ x: 0, dir: 1 as Dir, stride: 0, phase: 0, reach: 0, scale: 0, until: 0, todo: [] as Stretch[], soon: false });

  useEffect(() => {
    const b = box.current!;
    const size = new ResizeObserver(() => {
      const w = now.current;
      w.scale = svg.current!.clientWidth / PICTURE.w;
      w.reach = Math.max(0, b.clientWidth / 2 - HALF * w.scale);
      // the card got narrower: come along with its edge, and think again about where to go
      w.x = Math.max(-w.reach, Math.min(w.reach, w.x));
      w.todo = [];
      mover.current!.style.transform = `translate3d(${w.x.toFixed(2)}px, 0, 0)`;
    });
    size.observe(b);
    const sight = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    sight.observe(b);
    return () => {
      size.disconnect();
      sight.disconnect();
    };
  }, []);

  useClock(
    (t, dt) => {
      const root = svg.current?.firstElementChild;
      const w = now.current;
      if (!root || !w.scale) return;
      const speed = STRIDE * w.scale * PACE;
      if (!told && !w.todo.length && t >= w.until) {
        const next = planWalk(w.x, w.dir, w.reach, speed);
        w.until = t + (w.soon ? 0.4 : next.rest);
        w.todo = next.stretches;
        w.soon = false;
      }
      const going = !told && t >= w.until ? w.todo[0] : undefined;
      if (going) w.dir = going.dir;
      const s = stepTo(w.x, w.stride, going ?? { to: w.x, dir: w.dir }, speed, dt);
      if (going && s.there) w.todo.shift();
      w.phase += PACE * dt;
      w.x = s.x;
      w.stride = s.stride;
      mover.current!.style.transform = `translate3d(${s.x.toFixed(2)}px, 0, 0)`;
      const rest = actionPose("idle", t);
      const walk = walkCycle(w.phase, s.stride);
      const stay = told && s.stride === 0;
      applyPose(root, stay ? { flip: w.dir === -1 } : { ...rest, ...walk, bodyY: rest.bodyY! * (1 - s.stride) + walk.bodyY!, flip: w.dir === -1 });
      if (stay) setSettled(true);
    },
    seen && !reduced && !(told && settled),
  );

  // the standing figure, for a reader who turned motion off while it walked
  useEffect(() => {
    const root = svg.current?.firstElementChild;
    if (reduced && root) applyPose(root, { flip: now.current.dir === -1 });
  }, [reduced]);

  const figure = (
    <svg ref={svg} viewBox={`${PICTURE.x} ${PICTURE.y} ${PICTURE.w} ${PICTURE.h}`} aria-hidden focusable="false" className="block w-43 overflow-visible md:w-50">
      <MascotFigure />
    </svg>
  );
  return (
    <div ref={box} className={cn("relative flex items-end justify-center", className)}>
      <div ref={mover}>
        {reduced ? (
          figure
        ) : (
          <button
            type="button"
            onClick={() => {
              store(told ? "walks" : "stands");
              setSettled(false);
              now.current.todo = [];
              now.current.until = 0;
              now.current.soon = true;
            }}
            aria-label={told ? "ให้น้อง Edity เดิน" : "ให้น้อง Edity หยุดเดิน"}
            title={told ? "ให้น้อง Edity เดิน" : "ให้น้อง Edity หยุดเดิน"}
            className="block origin-bottom touch-manipulation select-none rounded-[40%] transition-[scale] duration-150 [-webkit-touch-callout:none] active:scale-[0.97]"
          >
            {figure}
          </button>
        )}
      </div>
    </div>
  );
}
