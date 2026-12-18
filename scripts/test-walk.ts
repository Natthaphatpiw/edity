// Checks where น้อง Edity walks on the home page. No browser, no server.
// Run with: npx tsx scripts/test-walk.ts
import assert from "node:assert/strict";
import { STRIDE, walkCycle } from "../src/components/mascot/motion";
import { planWalk, secondsFor, stepTo, type Dir } from "../src/components/mascot/walk";

const SPEED = 40;
let passed = 0;
const check = (name: string, run: () => void) => {
  run();
  passed++;
  console.log("ok", name);
};
/** the same numbers on every run */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

check("rests for 4 to 8 seconds, walks for 2 to 5, and never leaves the edge", () => {
  for (const reach of [20, 41, 74, 83, 300]) {
    const random = dice(reach);
    let x = 0;
    let dir: Dir = 1;
    for (let i = 0; i < 3000; i++) {
      const { rest, stretches } = planWalk(x, dir, reach, SPEED, random);
      assert(rest >= 4 && rest <= 8, `rest ${rest}`);
      let secs = 0;
      stretches.forEach((s, j) => {
        assert(Math.abs(s.to) <= reach + 1e-9, `to ${s.to} of ${reach}`);
        assert((s.to - x) * s.dir >= 0, "walks the way it faces");
        if (j) assert(s.dir === -stretches[j - 1].dir && Math.abs(x) === reach, "turns only at an end");
        secs += secondsFor(x, s.to, SPEED);
        x = s.to;
        dir = s.dir;
      });
      assert(secs >= 2 - 1e-9 && secs <= 5 + 1e-9, `walk ${secs} in ${reach}`);
    }
  }
});

check("stays where it is when there is no room", () => {
  assert.deepEqual(planWalk(0, 1, 0, SPEED).stretches, []);
  assert.deepEqual(planWalk(0, 1, -30, SPEED).stretches, []);
});

check("starts and stops softly, close to where it was going, in the time planned", () => {
  for (const fps of [20, 60, 120]) {
    const dt = 1 / fps;
    let x = -60;
    let stride = 0;
    let secs = 0;
    for (;;) {
      const s = stepTo(x, stride, { to: 70, dir: 1 }, SPEED, dt);
      assert(Math.abs(s.x - x) <= SPEED * dt + 1e-9, "no jump");
      assert(Math.abs(s.stride - stride) <= dt / 0.35 + 1e-9, "no jerk");
      ({ x, stride } = s);
      secs += dt;
      if (s.there) break;
      assert(secs < 10);
    }
    assert(Math.abs(x - 70) < 2.5, `${x} at ${fps}`);
    assert(Math.abs(secs - secondsFor(-60, 70, SPEED)) < 0.15, `${secs} at ${fps}`);
  }
});

check("comes to a stop within a step when told to", () => {
  let x = 0;
  let stride = 1;
  let frames = 0;
  for (; stride > 0; frames++) ({ x, stride } = stepTo(x, stride, { to: x, dir: 1 }, SPEED, 1 / 60));
  assert(frames <= 22 && x > 0 && x < 8);
});

check("the foot on the ground stays where it was put", () => {
  // a leg is 110 long from the hip to the sole; the left one is on the ground while cos(phase) < 0
  const foot = (phase: number, amount: number) => 110 * Math.sin((walkCycle(phase, amount).legL! * Math.PI) / 180) + STRIDE * amount * phase;
  for (const amount of [1, 0.5])
    for (let turn = 0; turn < 3; turn++) {
      const from = Math.PI * (2 * turn + 0.5) + 1e-6;
      for (let i = 0; i <= 50; i++) {
        const moved = foot(from + (Math.PI * 0.999999 * i) / 50, amount) - foot(from, amount);
        assert(Math.abs(moved) < 2, `${moved} at ${i}`);
      }
    }
});

check("a leg never jumps from one frame to the next", () => {
  for (let i = 0; i < 2000; i++) {
    const [a, b] = [walkCycle(i / 100), walkCycle((i + 1) / 100)];
    for (const k of ["legL", "legR", "liftL", "liftR"] as const) assert(Math.abs(a[k]! - b[k]!) < 0.4, `${k} at ${i}`);
  }
});

console.log(`${passed} checks passed`);
