"use client";

/**
 * What a wait looks like while Edity works: น้อง Edity acts out a small story, a few tips take
 * turns underneath, and one bar shows how far along the work is. Nothing here says what the
 * work consists of.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/util/format";
import { StoryStage } from "./StoryStage";
import { STORIES } from "./stories";
import { TIP_INTERVAL_MS, drawTips } from "./tips";

const LAST_STORY = "edity.wait.story";
const NO_TIPS: string[] = [];
const chosen = new Map<string | number, { story: string; tips: string[] }>();

/** one story and one hand of tips per run: the same for every part of the page that asks with the same key */
function forRun(run: string | number) {
  let pick = chosen.get(run);
  if (!pick) {
    let last: string | null = null;
    try {
      last = sessionStorage.getItem(LAST_STORY);
    } catch {
      /* private mode: any story will do */
    }
    const pool = STORIES.filter((s) => s.id !== last);
    const story = (pool.length ? pool : STORIES)[Math.floor(Math.random() * (pool.length || STORIES.length))];
    try {
      sessionStorage.setItem(LAST_STORY, story.id);
    } catch {
      /* same */
    }
    pick = { story: story.id, tips: drawTips() };
    chosen.clear();
    chosen.set(run, pick);
  }
  return pick;
}

const never = () => () => undefined;
/** the pick is made in the browser only, so a page rendered on the server never disagrees with it */
function usePick(run: string | number) {
  return useSyncExternalStore(
    never,
    () => forRun(run),
    () => null,
  );
}

/** the story for this run; a new run (a new `run` value) gets a different one from the last */
export function WaitingStory({ run, className }: { run: string | number; className?: string }) {
  const pick = usePick(run);
  const story = pick && (STORIES.find((s) => s.id === pick.story) ?? STORIES[0]);
  if (!story) return <div aria-hidden className={cn("aspect-[16/9] w-full", className)} />;
  return <StoryStage story={story} className={className} />;
}

/** three or four tips taking turns, with a soft crossfade; the reader can step ahead */
export function WaitingTips({ run, className }: { run: string | number; className?: string }) {
  const tips = usePick(run)?.tips ?? NO_TIPS;
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(true);
  const swap = useRef<ReturnType<typeof setTimeout>>(undefined);

  const next = () => {
    setShown(false);
    clearTimeout(swap.current);
    swap.current = setTimeout(() => {
      setAt((i) => (i + 1) % tips.length);
      setShown(true);
    }, 260);
  };
  const step = useRef(next);
  useEffect(() => {
    step.current = next;
  });

  // the timer restarts whenever the tip changes, so stepping ahead by hand gives the new tip its full time
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) step.current();
    }, TIP_INTERVAL_MS);
    return () => clearInterval(t);
  }, [at]);
  useEffect(() => () => clearTimeout(swap.current), []);

  if (!tips.length) return <div aria-hidden className={cn("min-h-[5.6em]", className)} />;
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink-2">
          เกร็ดระหว่างรอ{" "}
          <span className="tnum font-normal text-muted">
            {at + 1}/{tips.length}
          </span>
        </p>
        <p
          aria-live="polite"
          className={cn("mt-1 min-h-[3.3em] text-[15px] leading-[1.65] text-ink transition-opacity duration-300 ease-out motion-reduce:transition-none", shown ? "opacity-100" : "opacity-0")}
        >
          {tips[at]}
        </p>
      </div>
      {tips.length > 1 && (
        <button
          type="button"
          onClick={next}
          aria-label="เกร็ดถัดไป"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-ink-2 transition-colors hover:border-n-400 hover:text-ink"
        >
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}

/** how far past the last report the bar may drift, and how quickly it closes each gap (seconds to cover about two thirds) */
const AHEAD = 0.18;
const CATCH_UP_S = 1.2;
const DRIFT_S = 50;

/**
 * The number to show for work whose real progress arrives in jumps. It eases toward the real
 * value, keeps inching forward while nothing is reported, never steps back, and stops short of
 * 100% so that "done" is only ever said by the result itself.
 *
 * `run` restarts it from zero; `active` false holds it where it is (for example while the
 * reader is answering a question).
 */
export function useEasedProgress(real: number, active: boolean, run: string | number) {
  const [shown, setShown] = useState(0);
  const st = useRef({ shown: 0, real: 0, run });
  useEffect(() => {
    st.current.real = real;
  });
  useEffect(() => {
    const s = st.current;
    if (s.run !== run) {
      s.run = run;
      s.shown = 0;
    }
    if (!active) return;
    // measured in seconds, so a browser that slows this page's timers shows the same bar
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(5, Math.max(0, (now - last) / 1000));
      last = now;
      const target = Math.min(0.99, Math.max(0, s.real));
      // ahead of the report it may drift, slower the further ahead it gets: about a point every
      // few seconds at first, still moving after a couple of minutes without news
      const ceiling = Math.min(0.97, target + AHEAD);
      let v = s.shown;
      if (target > v) v += (target - v) * (1 - Math.exp(-dt / CATCH_UP_S)) + 0.005 * dt;
      else if (ceiling > v) v += (ceiling - v) * (1 - Math.exp(-dt / DRIFT_S));
      s.shown = Math.min(0.99, Math.max(s.shown, v));
      setShown(s.shown);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [active, run]);
  return shown;
}

/** the one bar: percent and time spent on the left and right above it */
export function WaitBar({ value, elapsed, tone = "light", className }: { value: number; elapsed: string; tone?: "light" | "dark"; className?: string }) {
  const pct = Math.min(99, Math.round(value * 100));
  return (
    <div className={className}>
      <div className={cn("tnum flex items-baseline justify-between text-[13px]", tone === "dark" ? "text-white/80" : "text-ink-2")}>
        <span className={cn("font-semibold", tone === "dark" ? "text-white" : "text-ink")}>{pct}%</span>
        <span>{elapsed}</span>
      </div>
      <div
        className={cn("mt-1.5 h-1.5 overflow-hidden rounded-full", tone === "dark" ? "bg-white/25" : "bg-n-100")}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="ความคืบหน้า"
      >
        <div
          className={cn("h-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none", tone === "dark" ? "bg-white" : "bg-sky-deep")}
          style={{ transform: `scaleX(${Math.max(0.02, value)})` }}
        />
      </div>
    </div>
  );
}
