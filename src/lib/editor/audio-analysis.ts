"use client";

import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";
import type { AssetSignals } from "./store";
import { blobForAsset } from "./persist";

const decodeCache = new Map<string, Promise<AudioBuffer | null>>();

/** Fallback decoder using mediabunny (handles QuickTime .mov / large files where WebAudio decodeAudioData can fail). */
async function decodeViaMediabunny(blob: Blob, targetRate: number): Promise<AudioBuffer | null> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) return null;
  const sink = new AudioBufferSink(track);
  const chunks: { buf: AudioBuffer; ts: number }[] = [];
  let maxEnd = 0;
  let channels = 1;
  let srcRate = targetRate;
  for await (const wrapped of sink.buffers()) {
    const b = wrapped.buffer;
    srcRate = b.sampleRate;
    channels = Math.min(2, Math.max(channels, b.numberOfChannels));
    const end = wrapped.timestamp + b.duration;
    if (end > maxEnd) maxEnd = end;
    chunks.push({ buf: b, ts: wrapped.timestamp });
  }
  if (!chunks.length || maxEnd <= 0) return null;
  const outCtx = new OfflineAudioContext(channels, Math.max(1, Math.ceil(maxEnd * targetRate)), targetRate);
  for (const { buf, ts } of chunks) {
    const s = outCtx.createBufferSource();
    s.buffer = buf;
    s.connect(outCtx.destination);
    s.start(Math.max(0, ts));
  }
  void srcRate;
  return await outCtx.startRendering();
}

async function decodeBlobAudio(blob: Blob, sampleRate = 16000): Promise<AudioBuffer | null> {
  try {
    const buf = await blob.arrayBuffer();
    const ctx = new OfflineAudioContext(1, 1, sampleRate);
    return await ctx.decodeAudioData(buf);
  } catch (e) {
    console.warn("decodeAudioData failed, falling back to mediabunny", e);
    try {
      return await decodeViaMediabunny(blob, sampleRate);
    } catch (e2) {
      console.warn("mediabunny audio decode failed", e2);
      return null;
    }
  }
}

/** Decodes the audio track of any media asset (video files included, incl. .mov). */
export function decodeAssetAudio(assetId: string, url: string, sampleRate = 16000): Promise<AudioBuffer | null> {
  const key = `${assetId}@${sampleRate}`;
  if (!decodeCache.has(key)) {
    decodeCache.set(
      key,
      (async () => {
        const blob = await blobForAsset(assetId, url);
        return decodeBlobAudio(blob, sampleRate);
      })().catch((e) => {
        // a failed read is not kept: once the file is chosen again it must be read again
        decodeCache.delete(key);
        throw e;
      }),
    );
  }
  return decodeCache.get(key)!;
}

function measureAudioBuffer(buf: AudioBuffer, opts: { minSilence?: number; windowMs?: number } = {}): AssetSignals {
  const minSilence = opts.minSilence ?? 0.25;
  const windowMs = opts.windowMs ?? 20;
  const data = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const win = Math.max(1, Math.round((sr * windowMs) / 1000));
  const n = Math.floor(data.length / win);
  const db = new Float32Array(n);
  const peaksPerSecond = 50;
  const peakWin = Math.max(1, Math.round(sr / peaksPerSecond));
  const peaks: number[] = [];
  let peakAmp = 0;
  for (let i = 0; i < data.length; i += peakWin) {
    let m = 0;
    const end = Math.min(data.length, i + peakWin);
    for (let j = i; j < end; j++) m = Math.max(m, Math.abs(data[j]));
    if (m > peakAmp) peakAmp = m;
    peaks.push(Math.min(1, m));
  }
  const peakDb = 20 * Math.log10(peakAmp + 1e-9);
  for (let w = 0; w < n; w++) {
    let sum = 0;
    for (let j = w * win; j < (w + 1) * win; j++) sum += data[j] * data[j];
    const rms = Math.sqrt(sum / win);
    db[w] = 20 * Math.log10(rms + 1e-9);
  }
  // Standard adaptive threshold — never distort silence detection for broken/silent source files;
  // instead report `audioIssue` so the UI warns the user to check their file.
  const sorted = Array.from(db).sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.15)] ?? -60;
  const speech = sorted[Math.floor(sorted.length * 0.7)] ?? -20;
  const audioIssue: AssetSignals["audioIssue"] =
    peakDb < -55 ? "no-audio" : peakDb < -26 || speech < -36 ? "too-quiet" : undefined;
  const threshold = Math.max(-52, Math.min(-28, Math.min(floor + 10, speech - 14)));
  const silences: { start: number; end: number }[] = [];
  if (!audioIssue) {
    let runStart = -1;
    for (let w = 0; w <= n; w++) {
      const silent = w < n && db[w] < threshold;
      if (silent && runStart < 0) runStart = w;
      if (!silent && runStart >= 0) {
        const s = (runStart * win) / sr;
        const e = (w * win) / sr;
        if (e - s >= minSilence) silences.push({ start: +s.toFixed(3), end: +e.toFixed(3) });
        runStart = -1;
      }
    }
  }
  const voiced = Array.from(db).filter((v) => v >= threshold).sort((a, b) => a - b);
  return {
    silences,
    peaks,
    peaksPerSecond,
    loudnessDb: voiced[Math.floor(voiced.length / 2)] ?? speech,
    noiseFloorDb: floor,
    peakDb: +peakDb.toFixed(1),
    audioIssue,
  };
}

/**
 * Lightweight pre-upload health check for QuickStudio so users are warned immediately
 * if their source file has missing or abnormally quiet audio.
 */
export async function checkFileAudioHealth(
  blob: Blob,
): Promise<{ audioIssue?: AssetSignals["audioIssue"]; peakDb?: number; loudnessDb?: number }> {
  const buf = await decodeBlobAudio(blob, 16000);
  if (!buf) return { audioIssue: "no-audio" };
  const sig = measureAudioBuffer(buf);
  return { audioIssue: sig.audioIssue, peakDb: sig.peakDb, loudnessDb: +sig.loudnessDb.toFixed(1) };
}

/**
 * Deterministic signal pass — runs in the browser before any LLM call.
 * Gives the AI exact silence timestamps (LLMs are not frame-accurate) and the
 * timeline its waveform.
 */
export async function analyzeAudio(
  assetId: string,
  url: string,
  opts: { minSilence?: number; windowMs?: number } = {},
): Promise<AssetSignals | null> {
  const buf = await decodeAssetAudio(assetId, url);
  if (!buf) return null;
  return measureAudioBuffer(buf, opts);
}
