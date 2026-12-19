"use client";

// Files the editor makes from a file of the project: a clip played backwards, a sound with a voice put on.
// The result is an ordinary file, so the preview, the exporter and the phone apps play it like any other.
import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";
import type { MediaAsset, VoiceKind } from "./types";
import { blobForAsset } from "./persist";
import { decodeAssetAudio } from "./audio-analysis";
import { VOICES, voiceLabel } from "./voices";

const SR = 48000;

/** the longest stretch played backwards in one go, and the longest sound a voice is put on */
export const REVERSE_MAX = 120;
export const VOICE_MAX = 20 * 60;

const baseName = (name: string) => name.replace(/\.[a-z0-9]+$/i, "");

/** a stretch of a decoded sound, backwards when asked */
function cutSound(buf: AudioBuffer, from: number, to: number, backwards: boolean): AudioBuffer {
  const a = Math.max(0, Math.round(from * buf.sampleRate));
  const b = Math.min(buf.length, Math.round(to * buf.sampleRate));
  const out = new AudioBuffer({ length: Math.max(1, b - a), numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const piece = buf.getChannelData(ch).slice(a, b);
    if (backwards) piece.reverse();
    out.copyToChannel(piece, ch);
  }
  return out;
}

/**
 * The stretch `from`..`to` (seconds) of a video file, played backwards, with its sound backwards too.
 * Frames are read a batch at a time from the end, so a long clip does not have to fit in memory.
 */
export async function reverseVideo(asset: MediaAsset, from: number, to: number, onProgress: (p: number) => void): Promise<File> {
  if (to - from > REVERSE_MAX) throw new Error(`เล่นถอยหลังได้ครั้งละไม่เกิน ${REVERSE_MAX / 60} นาที ตัดคลิปให้สั้นลงก่อน`);
  const blob = await blobForAsset(asset.id, asset.url);
  const track = await new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }).getPrimaryVideoTrack();
  if (!track) throw new Error("อ่านภาพจากคลิปนี้ไม่ได้");
  const stats = await track.computePacketStats(120);
  const fps = Math.max(12, Math.min(60, Math.round(stats.averagePacketRate || 30)));
  const scale = Math.min(1, 1920 / Math.max(track.displayWidth, track.displayHeight));
  const W = Math.max(2, Math.round((track.displayWidth * scale) / 2) * 2);
  const H = Math.max(2, Math.round((track.displayHeight * scale) / 2) * 2);
  const useMp4 = await canEncodeVideo("avc", { width: W, height: H });
  const aCodec = useMp4 && (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: SR })) ? "aac" : "opus";

  const sound = asset.hasAudio === false ? null : await decodeAssetAudio(asset.id, asset.url, SR).catch(() => null);
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d")!;
  const output = new Output({ format: useMp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: useMp4 ? "avc" : "vp9", bitrate: QUALITY_HIGH, keyFrameInterval: 1 });
  output.addVideoTrack(video, { frameRate: fps });
  const audio = sound ? new AudioBufferSource({ codec: aCodec, bitrate: QUALITY_HIGH }) : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();
  if (audio && sound) {
    await audio.add(cutSound(sound, from, to, true));
    audio.close();
  }

  const sink = new CanvasSink(track, { width: W, height: H, fit: "fill", poolSize: 2 });
  const total = Math.max(1, Math.floor((to - from) * fps));
  // a batch holds whole pictures: keep it near 160 MB
  const batch = Math.max(6, Math.min(30, Math.floor(160e6 / (W * H * 4))));
  const held = Array.from({ length: batch }, () => new OffscreenCanvas(W, H));
  let written = 0;
  for (let end = total; end > 0; end -= batch) {
    const start = Math.max(0, end - batch);
    const times = Array.from({ length: end - start }, (_, i) => from + (start + i) / fps);
    let k = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      const g = held[k].getContext("2d")!;
      g.clearRect(0, 0, W, H);
      if (frame) g.drawImage(frame.canvas as CanvasImageSource, 0, 0, W, H);
      else if (k > 0) g.drawImage(held[k - 1], 0, 0);
      k++;
    }
    for (let i = k - 1; i >= 0; i--) {
      ctx.drawImage(held[i], 0, 0);
      await video.add(written / fps, 1 / fps);
      written++;
    }
    onProgress(written / total);
  }
  video.close();
  await output.finalize();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("ทำไฟล์ถอยหลังไม่สำเร็จ");
  const ext = useMp4 ? "mp4" : "webm";
  return new File([buffer], `${baseName(asset.name)} ถอยหลัง.${ext}`, { type: useMp4 ? "video/mp4" : "video/webm" });
}

/* ------------------------------ voices ------------------------------ */

export { VOICES, voiceLabel };

/**
 * Changes pitch without changing length: two read heads slide along a short delay, one grain behind the other,
 * each faded in and out so the jump back is never heard. `ratio` 1.33 is about five semitones up.
 */
function shiftPitch(ctx: BaseAudioContext, input: AudioNode, ratio: number): AudioNode {
  const grain = 0.09;
  const n = Math.round(grain * ctx.sampleRate);
  const sweep = Math.abs(ratio - 1) * grain;
  const ramp = ctx.createBuffer(1, n, ctx.sampleRate);
  const fade = ctx.createBuffer(1, n, ctx.sampleRate);
  const r = ramp.getChannelData(0), f = fade.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const p = i / n;
    // a delay that shrinks plays faster (higher), one that grows plays slower (lower)
    r[i] = 0.005 + (ratio > 1 ? 1 - p : p) * sweep;
    f[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
  }
  const out = ctx.createGain();
  for (const head of [0, 1]) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0;
    const level = ctx.createGain();
    level.gain.value = 0;
    for (const [buffer, target] of [[ramp, delay.delayTime], [fade, level.gain]] as const) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(target);
      src.start(0, (head * grain) / 2);
    }
    input.connect(delay).connect(level).connect(out);
  }
  return out;
}

function voiceGraph(ctx: BaseAudioContext, input: AudioNode, voice: VoiceKind): AudioNode {
  if (voice === "high") return shiftPitch(ctx, input, 1.33);
  if (voice === "low") return shiftPitch(ctx, input, 0.76);
  if (voice === "robot") {
    // the level swings 55 times a second, which puts a hard buzz on every word
    const ring = ctx.createGain();
    ring.gain.value = 0;
    const osc = ctx.createOscillator();
    osc.frequency.value = 55;
    osc.connect(ring.gain);
    osc.start();
    const body = ctx.createBiquadFilter();
    body.type = "bandpass";
    body.frequency.value = 1200;
    body.Q.value = 0.5;
    const out = ctx.createGain();
    out.gain.value = 1.6;
    input.connect(ring).connect(body).connect(out);
    return out;
  }
  if (voice === "phone") {
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 400;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 3000;
    const drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 2.5);
    drive.curve = curve;
    const out = ctx.createGain();
    out.gain.value = 0.9;
    input.connect(high).connect(low).connect(drive).connect(out);
    return out;
  }
  // echo: the sound itself, and a copy that comes back quieter each time
  const out = ctx.createGain();
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.19;
  const back = ctx.createGain();
  back.gain.value = 0.42;
  input.connect(out);
  input.connect(delay);
  delay.connect(back).connect(delay);
  delay.connect(out);
  out.gain.value = 0.85;
  return out;
}

/** a decoded sound with a voice put on it: same length, same timing */
export async function renderVoice(sound: AudioBuffer, voice: VoiceKind): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(sound.numberOfChannels, sound.length, sound.sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = sound;
  voiceGraph(ctx, src, voice).connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

/** writes a sound as a small file the editor can import */
async function soundFile(sound: AudioBuffer, name: string): Promise<File> {
  const aac = await canEncodeAudio("aac", { numberOfChannels: sound.numberOfChannels, sampleRate: sound.sampleRate });
  const output = new Output({ format: aac ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });
  const source = new AudioBufferSource({ codec: aac ? "aac" : "opus", bitrate: QUALITY_HIGH });
  output.addAudioTrack(source);
  await output.start();
  await source.add(sound);
  source.close();
  await output.finalize();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("ทำไฟล์เสียงไม่สำเร็จ");
  return new File([buffer], `${name}.${aac ? "m4a" : "weba"}`, { type: aac ? "audio/mp4" : "audio/webm" });
}

/** the whole sound of a file with a voice put on, as a new sound file of the same length */
export async function voiceFile(asset: MediaAsset, voice: VoiceKind): Promise<File> {
  if (asset.duration > VOICE_MAX) throw new Error(`เปลี่ยนเสียงได้กับไฟล์ยาวไม่เกิน ${VOICE_MAX / 60} นาที`);
  const sound = await decodeAssetAudio(asset.id, asset.url, SR);
  if (!sound) throw new Error("ไฟล์นี้ไม่มีเสียงให้เปลี่ยน");
  return soundFile(await renderVoice(sound, voice), `${baseName(asset.name)} ${voiceLabel(voice)}`);
}
