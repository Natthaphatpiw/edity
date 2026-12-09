// Procedurally synthesizes the built-in SFX + music library as WAV files.
// Everything is generated from math, so it is royalty-free and safe for commercial clips.
// Run: node scripts/gen-audio.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "library");
mkdirSync(join(OUT, "sfx"), { recursive: true });
mkdirSync(join(OUT, "music"), { recursive: true });

// deterministic noise
let seed = 1234567;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const noise = () => rand() * 2 - 1;
const TAU = Math.PI * 2;

function writeWav(path, samples, sr) {
  // normalize to -1 dBFS peak
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const g = peak > 0 ? 0.89 / peak : 1;
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * g));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
}

const make = (sec, sr) => new Float32Array(Math.round(sec * sr));
// one-pole lowpass/highpass helpers (stateful)
const lp = (a) => {
  let y = 0;
  return (x, c = a) => (y += c * (x - y));
};
const hp = (a) => {
  let y = 0,
    px = 0;
  return (x) => {
    y = a * (y + x - px);
    px = x;
    return y;
  };
};

/* ------------------------------ SFX ------------------------------ */
const SR = 44100;
const sfx = {};

sfx.whoosh = () => {
  const d = 0.5, o = make(d, SR), f = lp(0.02);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, p = t / d;
    const env = Math.sin(Math.PI * Math.pow(p, 0.7)) ** 2;
    o[i] = f(noise(), 0.01 + 0.25 * Math.sin(Math.PI * p)) * env * 3;
  }
  return o;
};
sfx["swoosh-up"] = () => {
  const d = 0.7, o = make(d, SR), f = lp(0.02), h = hp(0.97);
  for (let i = 0; i < o.length; i++) {
    const p = i / o.length;
    const env = Math.pow(p, 1.6) * (1 - Math.pow(p, 8));
    o[i] = h(f(noise(), 0.02 + 0.4 * p)) * env * 4;
  }
  return o;
};
sfx.pop = () => {
  const d = 0.16, o = make(d, SR);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    const fr = 900 * Math.exp(-t * 28) + 180;
    ph += (TAU * fr) / SR;
    o[i] = Math.sin(ph) * Math.exp(-t * 30);
  }
  return o;
};
sfx.ding = () => {
  const d = 1.1, o = make(d, SR);
  const parts = [[1568, 1], [3136, 0.4], [4704, 0.18], [2349, 0.25]];
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    let s = 0;
    for (const [f, a] of parts) s += a * Math.sin(TAU * f * t) * Math.exp(-t * (3 + f / 1500));
    o[i] = s * Math.min(1, t * 400);
  }
  return o;
};
sfx.sparkle = () => {
  const d = 1.2, o = make(d, SR);
  const notes = Array.from({ length: 9 }, (_, k) => ({ at: k * 0.07 + rand() * 0.03, f: 2000 + rand() * 3000 }));
  for (const n of notes) {
    const s0 = Math.round(n.at * SR);
    for (let i = s0; i < o.length; i++) {
      const t = (i - s0) / SR;
      o[i] += 0.5 * Math.sin(TAU * n.f * t) * Math.exp(-t * 9) * Math.min(1, t * 800);
    }
  }
  return o;
};
sfx.boom = () => {
  const d = 1.4, o = make(d, SR), f = lp(0.05);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    const fr = 40 + 90 * Math.exp(-t * 6);
    ph += (TAU * fr) / SR;
    o[i] = Math.sin(ph) * Math.exp(-t * 2.4) + f(noise()) * Math.exp(-t * 9) * 1.5;
  }
  return o;
};
sfx.click = () => {
  const d = 0.06, o = make(d, SR), h = hp(0.6);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    o[i] = h(noise()) * Math.exp(-t * 160) + Math.sin(TAU * 2200 * t) * Math.exp(-t * 120) * 0.5;
  }
  return o;
};
sfx.cash = () => {
  const d = 1.0, o = make(d, SR), h = hp(0.8);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    let s = h(noise()) * Math.exp(-t * 40) * 0.6; // drawer clack
    for (const [at, f] of [[0.05, 2637], [0.16, 3520]]) {
      if (t >= at) {
        const u = t - at;
        s += (Math.sin(TAU * f * u) + 0.4 * Math.sin(TAU * f * 2.01 * u)) * Math.exp(-u * 5) * 0.6;
      }
    }
    o[i] = s;
  }
  return o;
};
sfx.shutter = () => {
  const d = 0.28, o = make(d, SR), h = hp(0.85);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    const a = Math.exp(-t * 70) + (t > 0.11 ? Math.exp(-(t - 0.11) * 60) * 0.8 : 0);
    o[i] = h(noise()) * a;
  }
  return o;
};
sfx.riser = () => {
  const d = 2.0, o = make(d, SR), f = lp(0.02);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, p = t / d;
    const fr = 200 * Math.pow(8, p);
    ph += (TAU * fr) / SR;
    const env = Math.pow(p, 2) * (p > 0.97 ? (1 - p) / 0.03 : 1);
    o[i] = (Math.sin(ph) * 0.4 + f(noise(), 0.05 + 0.5 * p) * 1.2) * env;
  }
  return o;
};
sfx.bubble = () => {
  const d = 0.25, o = make(d, SR);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    const fr = 300 + 1400 * (t / d);
    ph += (TAU * fr) / SR;
    o[i] = Math.sin(ph) * Math.sin(Math.PI * (t / d));
  }
  return o;
};
sfx.buzz = () => {
  const d = 0.45, o = make(d, SR), f = lp(0.2);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    const sq = Math.sign(Math.sin(TAU * 110 * t)) + 0.5 * Math.sign(Math.sin(TAU * 116 * t));
    o[i] = f(sq) * (t < 0.4 ? 1 : (0.45 - t) / 0.05) * 0.6;
  }
  return o;
};
sfx.scratch = () => {
  const d = 0.55, o = make(d, SR), f = lp(0.1);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    const fr = 500 + 400 * Math.sin(TAU * 9 * t);
    ph += (TAU * fr) / SR;
    o[i] = (f(noise(), 0.15) * 1.5 + Math.sin(ph) * 0.3) * Math.exp(-t * 3);
  }
  return o;
};
// "ตึ่ง" — thick plucked string (Karplus–Strong)
sfx.tung = () => {
  const d = 0.9, o = make(d, SR);
  const period = Math.round(SR / 98);
  const ring = Float32Array.from({ length: period }, () => noise());
  let idx = 0;
  for (let i = 0; i < o.length; i++) {
    const a = ring[idx], b = ring[(idx + 1) % period];
    ring[idx] = 0.996 * 0.5 * (a + b);
    o[i] = a;
    idx = (idx + 1) % period;
  }
  return o;
};
sfx.heartbeat = () => {
  const d = 1.0, o = make(d, SR);
  for (const at of [0, 0.22]) {
    let ph = 0;
    for (let i = Math.round(at * SR); i < o.length; i++) {
      const t = i / SR - at;
      ph += (TAU * (60 + 40 * Math.exp(-t * 20))) / SR;
      o[i] += Math.sin(ph) * Math.exp(-t * 14);
    }
  }
  return o;
};

/* ------------------------------ MUSIC ------------------------------ */
const MSR = 32000;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function renderMusic({ bpm, bars, fn }) {
  const beat = 60 / bpm;
  const dur = bars * 4 * beat;
  const o = make(dur, MSR);
  fn(o, beat, dur);
  // gentle fade at loop edges to avoid clicks
  const edge = Math.round(0.01 * MSR);
  for (let i = 0; i < edge; i++) {
    o[i] *= i / edge;
    o[o.length - 1 - i] *= i / edge;
  }
  return o;
}
function addTone(o, start, len, freq, amp, { type = "sine", attack = 0.005, decay = 4, detune = 0 } = {}) {
  const s0 = Math.round(start * MSR), n = Math.round(len * MSR);
  for (let i = 0; i < n && s0 + i < o.length; i++) {
    const t = i / MSR;
    const env = Math.min(1, t / attack) * Math.exp(-t * decay) * Math.min(1, (len - t) / 0.02);
    let v = 0;
    for (const f of detune ? [freq * (1 - detune), freq, freq * (1 + detune)] : [freq]) {
      const ph = TAU * f * t;
      v += type === "saw" ? ((ph / TAU) % 1) * 2 - 1 : type === "square" ? Math.sign(Math.sin(ph)) * 0.6 : type === "tri" ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : Math.sin(ph) + 0.25 * Math.sin(2 * ph);
    }
    o[s0 + i] += v * env * amp;
  }
}
function kick(o, at, amp = 1) {
  const s0 = Math.round(at * MSR);
  let ph = 0;
  for (let i = 0; i < 0.35 * MSR && s0 + i < o.length; i++) {
    const t = i / MSR;
    ph += (TAU * (45 + 110 * Math.exp(-t * 30))) / MSR;
    o[s0 + i] += Math.sin(ph) * Math.exp(-t * 9) * amp;
  }
}
function snare(o, at, amp = 0.5, tone = 0.2) {
  const s0 = Math.round(at * MSR), h = hp(0.7);
  for (let i = 0; i < 0.22 * MSR && s0 + i < o.length; i++) {
    const t = i / MSR;
    o[s0 + i] += (h(noise()) * Math.exp(-t * 22) + tone * Math.sin(TAU * 190 * t) * Math.exp(-t * 30)) * amp;
  }
}
function hat(o, at, amp = 0.18, len = 0.05) {
  const s0 = Math.round(at * MSR), h = hp(0.95);
  for (let i = 0; i < len * MSR && s0 + i < o.length; i++) {
    const t = i / MSR;
    o[s0 + i] += h(noise()) * Math.exp(-t * (1 / len) * 4) * amp;
  }
}
function lowpassInPlace(o, c) {
  const f = lp(c);
  for (let i = 0; i < o.length; i++) o[i] = f(o[i]);
}

const music = {};

// 120 BPM bright pop — teen, fast, hype reviews
music["upbeat-pop"] = () =>
  renderMusic({
    bpm: 120,
    bars: 8,
    fn(o, b) {
      const prog = [[60, 64, 67], [67, 71, 74], [69, 72, 76], [65, 69, 72]]; // C G Am F
      const bass = [36, 43, 45, 41];
      for (let bar = 0; bar < 8; bar++) {
        const t0 = bar * 4 * b;
        const ch = prog[bar % 4];
        for (let k = 0; k < 4; k++) kick(o, t0 + k * b, 0.9);
        snare(o, t0 + b, 0.45);
        snare(o, t0 + 3 * b, 0.45);
        for (let k = 0; k < 8; k++) hat(o, t0 + k * b * 0.5, k % 2 ? 0.14 : 0.08);
        for (let k = 0; k < 8; k++) addTone(o, t0 + k * b * 0.5, b * 0.45, midi(bass[bar % 4] + (k % 2 ? 12 : 0)), 0.32, { type: "tri", decay: 3 });
        for (const k of [0.5, 1.5, 2.5, 3.5]) for (const n of ch) addTone(o, t0 + k * b, b * 0.3, midi(n), 0.07, { type: "saw", decay: 8, detune: 0.004 });
        const mel = [ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 12];
        mel.forEach((n, k) => addTone(o, t0 + k * b, b * 0.9, midi(n), 0.06, { type: "square", decay: 5 }));
      }
    },
  });

// 85 BPM lo-fi chill — honest reviews, vlog, daily life
music["chill-lofi"] = () => {
  const o = renderMusic({
    bpm: 85,
    bars: 8,
    fn(o, b) {
      const prog = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]]; // Am7 Fmaj7 G7 Em7
      for (let bar = 0; bar < 8; bar++) {
        const t0 = bar * 4 * b;
        kick(o, t0, 0.7);
        kick(o, t0 + 2.5 * b, 0.55);
        snare(o, t0 + b, 0.3, 0.1);
        snare(o, t0 + 3 * b, 0.3, 0.1);
        for (let k = 0; k < 8; k++) hat(o, t0 + k * b * 0.5 + (k % 2 ? b * 0.08 : 0), 0.07, 0.04);
        for (const n of prog[bar % 4]) addTone(o, t0, b * 3.8, midi(n), 0.06, { decay: 0.6, attack: 0.02 });
        addTone(o, t0, b * 1.8, midi(prog[bar % 4][0] - 12), 0.25, { decay: 1.2 });
        addTone(o, t0 + 2 * b, b * 1.8, midi(prog[bar % 4][0] - 12), 0.2, { decay: 1.2 });
      }
    },
  });
  lowpassInPlace(o, 0.35);
  for (let i = 0; i < o.length; i++) o[i] += noise() * 0.004; // vinyl hiss
  return o;
};

// 70 BPM luxury ambient — perfume, premium brands, slow product shots
music["luxury-ambient"] = () => {
  const o = renderMusic({
    bpm: 70,
    bars: 6,
    fn(o, b) {
      const prog = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59]]; // Dmaj7-ish, Bm, G
      for (let bar = 0; bar < 6; bar++) {
        const t0 = bar * 4 * b;
        for (const n of prog[Math.floor(bar / 2) % 3]) addTone(o, t0, b * 4.2, midi(n), 0.07, { type: "saw", attack: 0.8, decay: 0.15, detune: 0.006 });
        const bell = [74, 78, 81, 78];
        bell.forEach((n, k) => (bar % 2 === 1 || k % 2 === 0) && addTone(o, t0 + k * b, b * 1.5, midi(n), 0.05, { decay: 2.5 }));
      }
    },
  });
  lowpassInPlace(o, 0.18);
  return o;
};

// 140 BPM half-time trap — hype, gadget, fashion transitions
music["hype-trap"] = () =>
  renderMusic({
    bpm: 140,
    bars: 8,
    fn(o, b) {
      const roots = [41, 41, 44, 39];
      for (let bar = 0; bar < 8; bar++) {
        const t0 = bar * 4 * b;
        kick(o, t0, 1);
        kick(o, t0 + 1.75 * b, 0.8);
        snare(o, t0 + 2 * b, 0.6, 0.25);
        for (let k = 0; k < 16; k++) hat(o, t0 + k * b * 0.25, k % 4 === 0 ? 0.13 : 0.07, 0.03);
        if (bar % 2 === 1) for (let k = 0; k < 6; k++) hat(o, t0 + 3.5 * b + (k * b) / 12, 0.08, 0.02);
        addTone(o, t0, b * 1.7, midi(roots[bar % 4] - 12), 0.45, { decay: 1.1 }); // 808
        addTone(o, t0 + 1.75 * b, b * 2, midi(roots[bar % 4] - 12), 0.4, { decay: 1.1 });
        [72, 75, 79, 75].forEach((n, k) => addTone(o, t0 + k * b, b * 0.5, midi(n + (roots[bar % 4] - 41)), 0.045, { type: "square", decay: 6 }));
      }
    },
  });

const meta = { sfx: {}, music: {} };
for (const [id, fn] of Object.entries(sfx)) {
  const s = fn();
  writeWav(join(OUT, "sfx", `${id}.wav`), s, SR);
  meta.sfx[id] = +(s.length / SR).toFixed(3);
}
for (const [id, fn] of Object.entries(music)) {
  const s = fn();
  writeWav(join(OUT, "music", `${id}.wav`), s, MSR);
  meta.music[id] = +(s.length / MSR).toFixed(3);
}
writeFileSync(join(ROOT, "src", "lib", "library", "durations.json"), JSON.stringify(meta, null, 2));
console.log(meta);
