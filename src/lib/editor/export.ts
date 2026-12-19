"use client";

/**
 * Client-side export: renders every frame with the same compositor as the preview,
 * decodes source video frame-accurately with mediabunny, mixes audio in an
 * OfflineAudioContext and encodes MP4 (H.264/AAC) with WebCodecs. No server ffmpeg.
 */
import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  EncodedAudioPacketSource,
  NullTarget,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_MEDIUM,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type WrappedCanvas,
} from "mediabunny";
import type { AudioClip, Project, VideoClip } from "./types";
import { clipEnd } from "./types";
import { projectDuration, sourceTimeAt } from "./ops";
import { speedAt } from "./speed";
import { cutoutOf, loadCutout } from "./cutout";
import { renderFrame, type Drawable } from "./render";
import { blobForAsset } from "./persist";
import { decodeAssetAudio } from "./audio-analysis";
import { volumeAt } from "./keyframes";
import { needsStage, stageSupported } from "./stage";
import { shownUntil } from "./transitions";

export interface ExportSettings {
  width: number;
  height: number;
  fps: number;
  quality: "medium" | "high";
  /** stop after this many seconds (the free preview shows only the opening) */
  maxDurationSec?: number;
  /** burned into every frame, over the whole picture: drafts sent out for review, the free preview */
  watermarkText?: string;
}

export interface ExportResult {
  blob: Blob;
  mime: string;
  ext: "mp4" | "webm";
}

type MediaClip = VideoClip | AudioClip;

async function mixAudio(project: Project, duration: number): Promise<AudioBuffer | null> {
  const SR = 48000;
  const mutedTracks = new Set(project.tracks.filter((t) => t.muted).map((t) => t.id));
  const clips = project.clips.filter(
    (c): c is MediaClip =>
      (c.type === "video" || c.type === "audio") && !c.muted && !mutedTracks.has(c.trackId) && (c.keys?.volume?.length ? c.keys.volume.some((k) => k.v > 0) : c.volume > 0),
  );
  const withAudio = clips.filter((c) => project.assets.find((a) => a.id === c.assetId)?.hasAudio !== false);
  if (withAudio.length === 0) return null;
  // The Web Audio compressor has 6 ms of look-ahead. Render that tail as well
  // so compensating for its latency retains the last samples of the project.
  const lookAhead = Math.round(0.006 * SR);
  const sampleCount = Math.max(1, Math.ceil(duration * SR));
  const ctx = new OfflineAudioContext(2, sampleCount + lookAhead, SR);

  // Transparent safety limiter (-1.5 dBFS) prevents digital clipping when layering speech + SFX + music
  // without altering normal clip volumes (1:1 parity with preview).
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1.5;
  limiter.knee.value = 4;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.08;
  limiter.connect(ctx.destination);

  const decoded = new Map<string, AudioBuffer>();
  for (const c of withAudio) {
    if (decoded.has(c.assetId)) continue;
    const asset = project.assets.find((a) => a.id === c.assetId)!;
    // a file that is gone or broken stops the export with its name, not the decoder's own words
    const buf = await decodeAssetAudio(asset.id, asset.url, SR).catch(() => {
      throw new Error(unreadable(asset));
    });
    if (buf) decoded.set(c.assetId, buf);
  }

  // merge adjacent speech intervals (gap < 0.45s) so jump cuts don't pump music volume up & down
  const rawSpeech = clips
    // speech is every sounding video clip, and a voice clip (a recording, or sound taken out of a video)
    .filter((c) => (c.type === "video" && project.assets.find((a) => a.id === c.assetId)?.hasAudio) || (c.type === "audio" && c.role === "voice"))
    .map((c) => [c.start, clipEnd(c)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const speech: [number, number][] = [];
  for (const [s, e] of rawSpeech) {
    const prev = speech[speech.length - 1];
    if (prev && s - prev[1] < 0.45) prev[1] = Math.max(prev[1], e);
    else speech.push([s, e]);
  }

  for (const c of withAudio) {
    const buf = decoded.get(c.assetId);
    if (!buf) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = c.speed;
    if (c.speedCurve && c.duration > 0.02) {
      // the sound follows the same speed curve as the picture
      const steps = Math.max(2, Math.min(8000, Math.ceil(c.duration * 200) + 1));
      const rates = new Float32Array(steps);
      for (let i = 0; i < steps; i++) rates[i] = speedAt(c, (i / (steps - 1)) * c.duration);
      src.playbackRate.setValueCurveAtTime(rates, c.start, c.duration);
    }
    const gain = ctx.createGain();
    // a keyframed volume is drawn as a curve on its own gain stage; fades and ducking then work on a level of 1
    const volumeKeys = c.keys?.volume?.length ? c.keys.volume : null;
    const v = volumeKeys ? 1 : Math.min(2, c.volume);
    const end = clipEnd(c);
    // 10ms micro-fade on jump-cut video clips eliminates audible clicks/pops at cut boundaries
    const microFade = c.type === "video" ? Math.min(0.012, c.duration * 0.1) : 0;
    const fIn = Math.max(c.fadeIn, microFade);
    const fOut = Math.max(c.fadeOut, microFade);
    const ducked = c.type === "audio" && c.duck && c.role !== "voice";
    const isSpoken = (t: number) => ducked && speech.some(([s, e]) => t >= s && t <= e);
    const levelAt = (t: number) => (isSpoken(t) ? v * 0.32 : v);

    gain.gain.setValueAtTime(fIn > 0 ? 0 : levelAt(c.start), c.start);
    if (fIn > 0) gain.gain.linearRampToValueAtTime(levelAt(c.start + fIn), c.start + fIn);
    if (ducked) {
      const ramp = 0.15;
      const bodyStart = c.start + fIn;
      const bodyEnd = Math.max(bodyStart, end - fOut);
      for (const [s, e] of speech) {
        if (e <= bodyStart || s >= bodyEnd) continue;
        const a = Math.max(bodyStart, s);
        const b = Math.min(bodyEnd, e);
        if (a > bodyStart + 0.02) {
          gain.gain.setValueAtTime(v, Math.max(bodyStart, a - ramp));
          gain.gain.linearRampToValueAtTime(v * 0.32, a);
        } else {
          gain.gain.setValueAtTime(v * 0.32, a);
        }
        if (b < bodyEnd - 0.02) {
          gain.gain.setValueAtTime(v * 0.32, b);
          gain.gain.linearRampToValueAtTime(v, Math.min(bodyEnd, b + ramp));
        }
      }
    }
    if (fOut > 0 && end - fOut > c.start + fIn) {
      gain.gain.setValueAtTime(levelAt(end - fOut), end - fOut);
      gain.gain.linearRampToValueAtTime(0, end);
    }
    if (volumeKeys) {
      const steps = Math.max(2, Math.min(6000, Math.ceil(c.duration * 100) + 1));
      const curve = new Float32Array(steps);
      for (let i = 0; i < steps; i++) curve[i] = Math.max(0, Math.min(2, volumeAt(c, (i / (steps - 1)) * c.duration)));
      const keyed = ctx.createGain();
      keyed.gain.setValueCurveAtTime(curve, c.start, Math.max(0.01, c.duration));
      src.connect(keyed).connect(gain).connect(limiter);
    } else src.connect(gain).connect(limiter);
    let offset = c.trimStart;
    if (c.type === "audio" && c.loop) {
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = buf.duration;
      offset = offset % buf.duration;
    }
    src.start(c.start, offset);
    src.stop(end);
  }
  const mixed = await ctx.startRendering();
  for (let channel = 0; channel < 2; channel++) {
    // Shift in place to avoid a second full-length stereo buffer for long projects.
    mixed.getChannelData(channel).copyWithin(0, lookAhead).fill(0, sampleCount);
  }
  return mixed;
}

/**
 * Rows of slanted text across the whole frame that drift as the clip plays, so it cannot be
 * cropped off or painted over once, and the picture under it can still be checked.
 */
function drawWatermark(ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, text: string, W: number, H: number, t: number, font: string) {
  const size = Math.max(14, Math.round(Math.min(W, H) * 0.04));
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.font = `700 ${size}px ${font}, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = Math.max(1.5, size * 0.09);
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  const stepX = ctx.measureText(text).width + size * 3.2;
  const stepY = size * 5.6;
  const far = Math.hypot(W, H) / 2 + stepX;
  const drift = (t * size * 0.7) % stepX;
  for (let y = -Math.ceil(far / stepY) * stepY, row = 0; y <= far; y += stepY, row++)
    for (let x = -Math.ceil(far / stepX) * stepX - drift + (row % 2 ? stepX / 2 : 0); x <= far; x += stepX) {
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    }
  ctx.restore();
}

/**
 * A source time this close before a frame shows that frame. Clip edges rarely sit on the frame grid (a clip that
 * follows a 9.967 s clip starts 0.3 ms before a frame), and float sums can land a hair short. The iPhone and Android
 * exports use the same 2 ms, so one project gives the same frames everywhere.
 */
export const FRAME_GRACE = 0.002;

/** what the person reads when a file of the project cannot be opened */
function unreadable(a: { name: string; kind: string }) {
  const what = a.kind === "image" ? "รูป" : a.kind === "audio" ? "เสียง" : "คลิป";
  return `เปิด${what} "${a.name}" ไม่ได้ ไฟล์อาจถูกลบหรือย้ายไป ลองเลือกไฟล์นี้ใหม่แล้วส่งออกอีกครั้ง`;
}

export async function exportProject(
  project: Project,
  settings: ExportSettings,
  fonts: Record<string, string>,
  onProgress: (p: number, label: string) => void,
  signal?: AbortSignal,
): Promise<ExportResult> {
  const { width: W, height: H, fps } = settings;
  const fullDuration = projectDuration(project);
  const duration = settings.maxDurationSec && settings.maxDurationSec > 0 ? Math.min(fullDuration, settings.maxDurationSec) : fullDuration;
  if (duration <= 0) throw new Error("ไทม์ไลน์ว่าง ยังไม่มีอะไรให้ export");
  const frames = Math.max(1, Math.ceil(duration * fps - 1e-6));

  const useMp4 = await canEncodeVideo("avc", { width: W, height: H });
  const vCodec = useMp4 ? "avc" : "vp9";
  const aCodec = useMp4 && (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000 })) ? "aac" : "opus";

  const canvas: HTMLCanvasElement | OffscreenCanvas =
    typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  const scratch: HTMLCanvasElement | OffscreenCanvas =
    typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

  onProgress(0, "กำลังมิกซ์เสียง…");
  const audio = await mixAudio(project, duration);

  const output = new Output({ format: useMp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });
  const quality = settings.quality === "high" ? QUALITY_HIGH : QUALITY_MEDIUM;
  const videoSource = new CanvasSource(canvas, { codec: vCodec, bitrate: quality, keyFrameInterval: 2 });
  output.addVideoTrack(videoSource, { frameRate: fps });
  const audioSource = audio ? new EncodedAudioPacketSource(aCodec) : null;
  if (audioSource) output.addAudioTrack(audioSource);
  await output.start();
  if (audioSource && audio) {
    // Keep the encoder's priming timestamps but exclude padding past the last video frame.
    const end = Math.min(duration, frames / fps);
    const packets: Parameters<EncodedAudioPacketSource["add"]>[] = [];
    const encoder = new AudioBufferSource({
      codec: aCodec, bitrate: quality,
      onEncodedPacket(packet, meta) {
        if (packet.timestamp >= end) return;
        const length = Math.min(packet.duration, end - packet.timestamp);
        packets.push([length < packet.duration ? packet.clone({ duration: length }) : packet, meta]);
      },
    });
    const encoded = new Output({ format: useMp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new NullTarget() });
    encoded.addAudioTrack(encoder);
    await encoded.start();
    await encoder.add(audio);
    encoder.close();
    await encoded.finalize();
    for (const [packet, meta] of packets) await audioSource.add(packet, meta);
    audioSource.close();
  }

  // --- frame-accurate video decoding ---
  const sinks = new Map<string, Promise<CanvasSink | null>>();
  const sinkFor = (assetId: string) => {
    if (!sinks.has(assetId)) {
      sinks.set(
        assetId,
        (async () => {
          const asset = project.assets.find((a) => a.id === assetId);
          if (!asset) return null;
          // a missing or unreadable file reads as "no picture", which stops the export in Thai below
          const track = await blobForAsset(asset.id, asset.url)
            .then((blob) => new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }).getPrimaryVideoTrack())
            .catch(() => null);
          if (!track) return null;
          const dw = track.displayWidth,
            dh = track.displayHeight;
          const s = Math.min(1, Math.max(W / dw, H / dh) * 1.25);
          return new CanvasSink(track, { width: Math.round(dw * s), height: Math.round(dh * s), fit: "fill", poolSize: 3 });
        })(),
      );
    }
    return sinks.get(assetId)!;
  };

  const hidden = new Set(project.tracks.filter((track) => track.hidden).map((track) => track.id));
  const videoClips = project.clips.filter((c): c is VideoClip => c.type === "video" && !hidden.has(c.trackId));
  const iters = new Map<string, AsyncGenerator<WrappedCanvas | null, void, unknown>>();
  const current = new Map<string, Drawable | null>();
  // which frame each clip holds, so a held frame is not put through the background model again
  const frameNo = new Map<string, number>();
  if (project.clips.some((c) => (c.type === "video" || c.type === "image") && c.cutout && !hidden.has(c.trackId)) && !(await loadCutout()))
    throw new Error("โหลดตัวลบพื้นหลังไม่สำเร็จ ลองส่งออกอีกครั้ง หรือปิดลบพื้นหลังของคลิปก่อน");
  const images = new Map<string, Drawable>();
  for (const a of project.assets.filter((x) => x.kind === "image")) {
    const bmp = await blobForAsset(a.id, a.url)
      .then((blob) => createImageBitmap(blob))
      .catch(() => {
        throw new Error(unreadable(a));
      });
    images.set(a.id, { src: bmp, w: bmp.width, h: bmp.height });
  }

  // a clip going out is still drawn while the transition into the next clip runs: its footage goes on, or its last frame holds
  const endOf = (c: VideoClip) => shownUntil(project, c);
  const frameTimes = (c: VideoClip) => {
    const out: number[] = [];
    const first = Math.ceil(c.start * fps - 1e-6);
    const len = project.assets.find((a) => a.id === c.assetId)?.duration ?? 0;
    const last = len > 0 ? Math.max(0, len - 1 / fps) : Infinity;
    for (let i = first; i / fps < endOf(c) - 1e-6; i++) {
      const st = sourceTimeAt(c, i / fps) + FRAME_GRACE;
      out.push(Math.max(0, i / fps < clipEnd(c) - 1e-6 ? st : Math.min(st, last)));
    }
    return out;
  };

  try {
    // a clip drawn by the graphics card must not lose its look half way through the file
    const staged = project.clips.some((c) => (c.type === "video" || c.type === "image") && needsStage(c)) && stageSupported();
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) {
        await output.cancel();
        throw new DOMException("ยกเลิกแล้ว", "AbortError");
      }
      const t = i / fps;
      // advance decoders of active clips
      for (const c of videoClips) {
        const active = c.start <= t && t < endOf(c);
        if (!active) {
          const it = iters.get(c.id);
          if (it && t >= endOf(c)) {
            void it.return(undefined);
            iters.delete(c.id);
            current.delete(c.id);
          }
          continue;
        }
        let it = iters.get(c.id);
        if (!it) {
          const sink = await sinkFor(c.assetId);
          if (!sink) {
            await output.cancel();
            throw new Error("อ่านภาพจากคลิปไม่ได้ ลองเลือกไฟล์ต้นฉบับอีกครั้ง");
          }
          it = sink.canvasesAtTimestamps(frameTimes(c));
          iters.set(c.id, it);
        }
        const r = await it.next();
        if (!r.done && r.value) {
          current.set(c.id, { src: r.value.canvas as CanvasImageSource, w: r.value.canvas.width, h: r.value.canvas.height });
          frameNo.set(c.id, (frameNo.get(c.id) ?? 0) + 1);
        }
      }
      renderFrame(ctx, project, t, {
        width: W,
        height: H,
        fonts,
        scratch,
        sources: {
          video: (c) => {
            const d = current.get(c.id) ?? null;
            return d && c.cutout ? cutoutOf(d, c.id, frameNo.get(c.id) ?? 0) : d;
          },
          image: (id, c) => {
            const d = images.get(id) ?? null;
            return d && c?.cutout ? cutoutOf(d, `img:${id}`, 0) : d;
          },
        },
      });
      if (settings.watermarkText) drawWatermark(ctx, settings.watermarkText, W, H, t, fonts["noto-sans-thai"]);
      if (staged && !stageSupported()) throw new Error("การ์ดจอหยุดทำงานระหว่างส่งออก บางเฟรมจะไม่มีเส้นโค้งสี กรีนสกรีน หรือมาสก์ ลองส่งออกอีกครั้ง");
      await videoSource.add(t, 1 / fps);
      if (i % 5 === 0) onProgress(i / frames, `กำลังเรนเดอร์ ${i}/${frames} เฟรม`);
    }
  } finally {
    for (const it of iters.values()) void it.return(undefined);
  }
  videoSource.close();
  await output.finalize();
  onProgress(1, "เสร็จแล้ว");
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("export ล้มเหลว");
  const mime = useMp4 ? "video/mp4" : "video/webm";
  return { blob: new Blob([buffer], { type: mime }), mime, ext: useMp4 ? "mp4" : "webm" };
}
