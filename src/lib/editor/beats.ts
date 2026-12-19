// Finds the beats of a piece of music from its samples. No browser API: it runs anywhere.
// Method: how suddenly the sound gets louder in three bands, the tempo that repeats most in that,
// then the row of beats at that tempo that sits best on the sudden moments (Ellis, "Beat Tracking by Dynamic Programming", 2007).

export interface Beats {
  bpm: number;
  /** seconds from the start of the samples */
  beats: number[];
}

const HOP_SEC = 0.01;
const BAND_WEIGHT = [2, 1, 0.4];

/** how suddenly the sound rises, one number every 10 ms */
function onsets(x: Float32Array, sr: number): Float32Array {
  const hop = Math.max(1, Math.round(sr * HOP_SEC));
  const n = Math.floor(x.length / hop);
  const out = new Float32Array(n);
  // one-pole splits: below ~200 Hz, 200 Hz to ~2 kHz, above
  const aLow = 1 - Math.exp((-2 * Math.PI * 200) / sr);
  const aMid = 1 - Math.exp((-2 * Math.PI * 2000) / sr);
  let low = 0, mid = 0;
  const prev = [0, 0, 0];
  for (let f = 0; f < n; f++) {
    const e = [0, 0, 0];
    for (let i = f * hop, end = i + hop; i < end; i++) {
      const s = x[i];
      low += aLow * (s - low);
      mid += aMid * (s - mid);
      e[0] += low * low;
      e[1] += (mid - low) * (mid - low);
      e[2] += (s - mid) * (s - mid);
    }
    let flux = 0;
    for (let b = 0; b < 3; b++) {
      const v = Math.log1p((1000 * e[b]) / hop);
      // the bass carries the beat in most music; hats and claps often fall between beats
      if (f > 0) flux += BAND_WEIGHT[b] * Math.max(0, v - prev[b]);
      prev[b] = v;
    }
    out[f] = flux;
  }
  // take away the slow level (1 s around each point) and keep what stands above it
  const half = Math.round(0.5 / HOP_SEC);
  const sums = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + out[i];
  let sq = 0;
  const flat = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half), b = Math.min(n, i + half + 1);
    const v = Math.max(0, out[i] - (sums[b] - sums[a]) / (b - a));
    flat[i] = v;
    sq += v * v;
  }
  const std = Math.sqrt(sq / Math.max(1, n)) || 1;
  for (let i = 0; i < n; i++) flat[i] /= std;
  return flat;
}

/** frames between beats: the gap that repeats most, leaning towards 120 a minute */
function period(env: Float32Array): number {
  const n = Math.min(env.length, Math.round(90 / HOP_SEC));
  const lo = Math.round(60 / 200 / HOP_SEC), hi = Math.round(60 / 60 / HOP_SEC);
  let best = 0, bestScore = -Infinity;
  for (let lag = lo; lag <= hi; lag++) {
    let ac = 0;
    for (let i = lag; i < n; i++) ac += env[i] * env[i - lag];
    // a beat that is right also shows at twice and three times its gap
    let ac2 = 0, ac3 = 0;
    for (let i = lag * 2; i < n; i++) ac2 += env[i] * env[i - lag * 2];
    for (let i = lag * 3; i < n; i++) ac3 += env[i] * env[i - lag * 3];
    const octaves = Math.log2(60 / (lag * HOP_SEC) / 120);
    const score = (ac / (n - lag) + (0.5 * ac2) / Math.max(1, n - lag * 2) + (0.25 * ac3) / Math.max(1, n - lag * 3)) * Math.exp(-0.5 * octaves * octaves);
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  return best;
}

export function detectBeats(samples: Float32Array, sampleRate: number): Beats {
  const env = onsets(samples, sampleRate);
  const n = env.length;
  if (n < Math.round(2 / HOP_SEC)) return { bpm: 0, beats: [] };
  const per = period(env);
  if (!per) return { bpm: 0, beats: [] };

  // each moment's own strength, spread a little so a beat a frame early or late still counts
  const local = new Float32Array(n);
  const w = Math.max(1, Math.round(per / 16));
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = -w; k <= w; k++) if (i + k >= 0 && i + k < n) v += env[i + k] * Math.exp(-0.5 * ((k * 4) / w) ** 2);
    local[i] = v;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, local[i]);
  if (peak <= 0) return { bpm: 0, beats: [] };

  const TIGHT = 100;
  const score = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);
  const from = -2 * per, to = -Math.round(per / 2);
  const cost = new Float64Array(to - from + 1);
  for (let k = from; k <= to; k++) cost[k - from] = -TIGHT * Math.log(-k / per) ** 2;
  let started = false;
  for (let i = 0; i < n; i++) {
    let bestV = -Infinity, bestP = -1;
    for (let k = from; k <= to; k++) {
      const p = i + k;
      const v = cost[k - from] + (p >= 0 ? score[p] : 0);
      if (v > bestV) {
        bestV = v;
        bestP = p;
      }
    }
    score[i] = local[i] + bestV;
    if (!started && local[i] < 0.01 * peak) back[i] = -1;
    else {
      back[i] = bestP;
      started = true;
    }
  }
  // the last beat: the last local high point of the running score that is not a weak one
  const highs: number[] = [];
  for (let i = 1; i < n - 1; i++) if (score[i] > score[i - 1] && score[i] >= score[i + 1]) highs.push(i);
  if (!highs.length) return { bpm: 0, beats: [] };
  const sorted = highs.map((i) => score[i]).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  let last = highs[highs.length - 1];
  for (let k = highs.length - 1; k >= 0; k--)
    if (score[highs[k]] * 2 > median) {
      last = highs[k];
      break;
    }
  const frames: number[] = [];
  for (let i = last; i >= 0; i = back[i]) frames.push(i);
  frames.reverse();
  // silence before the music starts or after it ends carries no beats
  let rms = 0;
  for (const f of frames) rms += local[f] * local[f];
  const floor = 0.3 * Math.sqrt(rms / frames.length);
  let a = 0, b = frames.length - 1;
  while (a < b && local[frames[a]] < floor) a++;
  while (b > a && local[frames[b]] < floor) b--;
  // a frame is a whole number of samples, so it is not exactly 10 ms long
  const frameSec = Math.max(1, Math.round(sampleRate * HOP_SEC)) / sampleRate;
  const beats = frames.slice(a, b + 1).map((f) => Math.round(f * frameSec * 1000) / 1000);
  return { bpm: Math.round((60 / (per * frameSec)) * 10) / 10, beats };
}
