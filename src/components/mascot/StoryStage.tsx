"use client";

/**
 * The little scene น้อง Edity acts out while the reader waits. Plays one story on a loop;
 * stops when the tab is hidden, and shows a single still frame when motion is reduced.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/util/format";
import { applyPose } from "./figure";
import { useClock, useReducedMotion } from "./motion";
import { VIEW, type Story, type StoryApi } from "./stories/kit";

function apiFor(svg: SVGSVGElement): StoryApi {
  const cache = new Map<string, SVGElement | null>();
  const el = (name: string) => {
    if (!cache.has(name)) cache.set(name, svg.querySelector<SVGElement>(`[data-s="${name}"]`));
    return cache.get(name) ?? null;
  };
  const fig = svg.querySelector('[data-p="root"]');
  const set = (name: string, attr: string, value: string) => {
    const node = el(name);
    if (node && node.getAttribute(attr) !== value) node.setAttribute(attr, value);
  };
  return {
    fig: (pose) => fig && applyPose(fig, pose),
    put: (name, transform, opacity) => {
      set(name, "transform", transform);
      if (opacity !== undefined) set(name, "opacity", (Math.round(opacity * 100) / 100).toString());
    },
    attr: set,
    show: (name, on) => set(name, "display", on ? "inline" : "none"),
  };
}

export function StoryStage({ story, className, at }: { story: Story; className?: string; /** hold this second instead of playing (for checking a frame) */ at?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const api = useRef<StoryApi | null>(null);
  const reduced = useReducedMotion();
  const held = at !== undefined || reduced;

  const draw = useCallback(
    (t: number) => {
      if (!svg.current) return;
      api.current ??= apiFor(svg.current);
      const u = ((t % story.length) + story.length) % story.length;
      story.frame(u, api.current);
      if (story.cut) {
        const fade = Math.min(1, u / 0.4, (story.length - u) / 0.4);
        const v = (Math.round(fade * 100) / 100).toString();
        if (svg.current.style.opacity !== v) svg.current.style.opacity = v;
      }
    },
    [story],
  );
  useEffect(() => {
    api.current = null;
  }, [story]);

  useClock(draw, !held);
  useEffect(() => {
    if (held) draw(at ?? story.still);
  }, [held, at, story, draw]);

  const Scene = useMemo(() => story.Scene, [story]);
  return (
    <svg ref={svg} key={story.id} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="img" aria-label={story.label} className={cn("block h-auto w-full select-none", className)}>
      <Scene />
    </svg>
  );
}
