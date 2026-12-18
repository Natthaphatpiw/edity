/**
 * Where น้อง Edity walks when it strolls along an edge: 0 is the middle, `reach` is how far it may go
 * to either side. Only numbers, so scripts/test-walk.ts can check them. See home/Walker.tsx.
 */

/** seconds it takes to get from standing to a full stride, and back */
export const SOFT = 0.35;
const REST = [4, 8];
const WALK = [2, 5];
/** less room than this to both sides together: it stays where it is */
const MIN_ROOM = 24;

export type Dir = 1 | -1;
/** one way without turning; it stands for a moment at the end of it */
export interface Stretch {
  to: number;
  dir: Dir;
}

const between = ([lo, hi]: number[], k: number) => lo + (hi - lo) * k;
/** how long a stretch takes, with the slow start and the slow end */
export const secondsFor = (from: number, to: number, speed: number) => Math.abs(to - from) / speed + SOFT;

/** the next rest (4 to 8 seconds) and the walk after it (2 to 5), turning round at the ends */
export function planWalk(x: number, dir: Dir, reach: number, speed: number, random: () => number = Math.random): { rest: number; stretches: Stretch[] } {
  const rest = between(REST, random());
  const stretches: Stretch[] = [];
  if (reach * 2 < MIN_ROOM) return { rest, stretches };
  const ahead = (d: Dir) => secondsFor(x, d * reach, speed);
  // not even a short walk left this way: turn round before setting off
  if (ahead(dir) < WALK[0] && ahead(-dir as Dir) > ahead(dir)) dir = -dir as Dir;
  let left = between(WALK, random());
  let walked = 0;
  for (;;) {
    const room = ahead(dir);
    if (room >= left) {
      stretches.push({ to: x + dir * (left - SOFT) * speed, dir });
      break;
    }
    stretches.push({ to: dir * reach, dir });
    x = dir * reach;
    dir = -dir as Dir;
    walked += room;
    left -= room;
    if (walked >= WALK[0] && left < 1) break;
    // never a step or two back and nothing more
    left = Math.max(left, 1, WALK[0] - walked);
  }
  return { rest, stretches };
}

/**
 * One frame. `stride` is 0 standing … 1 in full stride; the ground covered follows it, which is what
 * keeps the feet from sliding. Give `to` = `x` to bring it to a stop.
 */
export function stepTo(x: number, stride: number, { to, dir }: Stretch, speed: number, dt: number) {
  const going = (to - x) * dir > (speed * stride * stride * SOFT) / 2;
  const next = going ? Math.min(1, stride + dt / SOFT) : Math.max(0, stride - dt / SOFT);
  return { x: x + (dir * speed * dt * (stride + next)) / 2, stride: next, there: !going && next === 0 };
}
