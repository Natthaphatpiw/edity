// Phase 4 projects, made with the web editor's own timeline operations. One JSON per case; every platform exports it as is.
import { addAsset, addClip, appendToMain, compactMain, createProject, mainTrack, makeAudioClip, makeImageClip, makeVideoClip, setSpeed, splitClip, trimClip, updateClip, addTrack } from "@/lib/editor/ops";
import { textOn } from "@/lib/clips/openings";
import { DEFAULT_FILTER, DEFAULT_TRANSFORM, FILTER_PRESETS } from "@/lib/editor/presets";
import type { MediaAsset, Project, VideoClip } from "@/lib/editor/types";

type Media = Record<string, { w: number; h: number; d: number; fps?: number; audio: boolean; kind: "video" | "audio" | "image" }>;

export function build(media: Media) {
  const asset = (file: string): MediaAsset => {
    const m = media[file];
    return { id: "p4_" + file.replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]/gi, "_"), kind: m.kind, name: file, url: "media/" + file, duration: m.d, width: m.w, height: m.h, hasAudio: m.audio, source: "upload" };
  };
  const base = (name: string, ratio: Project["aspectRatio"] = "9:16") => ({ ...createProject(name), id: "p4_" + name, aspectRatio: ratio, background: "#000000" });
  const main = (p: Project) => p.clips.filter((c) => c.trackId === mainTrack(p).id).sort((a, b) => a.start - b.start);
  const out: Record<string, { project: Project; exports: { w: number; h: number; fps: number }[]; note: string }> = {};

  // E01: two half-second pieces of a 60 fps file, the later one first
  {
    const a = asset("e01-2s-60.mp4");
    let p: Project = addAsset(base("e01"), a);
    p = { ...p, clips: [makeVideoClip(a, 0, 1.25, 1.75), makeVideoClip(a, 0.5, 0.25, 0.75)].map((c) => ({ ...c, trackId: mainTrack(p).id })) };
    out.e01 = { project: p, exports: [24, 30, 60].map((fps) => ({ w: 360, h: 640, fps })), note: "src 1.25-1.75 then 0.25-0.75" };
  }

  // E02: split, trim the start, 2x and 0.5x, close the gap
  {
    const a = asset("e02-15s-30.mp4");
    let p: Project = appendToMain(addAsset(base("e02"), a), a);
    const [q, left, right] = splitClip(p, p.clips[0].id, 4);
    p = trimClip(q, left!, "start", 1);
    const [q2, r1, r2] = splitClip(p, right!, 8);
    p = setSpeed(q2, r1!, 2);
    p = trimClip(p, r2!, "end", 11);
    p = setSpeed(p, r2!, 0.5);
    p = compactMain(p);
    out.e02 = { project: p, exports: [24, 30, 60].map((fps) => ({ w: 360, h: 640, fps })), note: "src 1-4 @1x, 4-8 @2x, 8-11 @0.5x" };
  }

  // E03: contain fit of wide and square sources in 9:16, 16:9 and 1:1, on a magenta ground that the sources never use
  {
    const wide = asset("e03-wide-5s.mp4"), square = asset("e03-square-5s.mp4");
    const two = (name: string, ratio: Project["aspectRatio"], w: number, h: number) => {
      let p: Project = addAsset(addAsset({ ...base(name, ratio), background: "#ff00ff" }, wide), square);
      const m = mainTrack(p).id;
      p = { ...p, clips: [makeVideoClip(wide, 0, 1, 3), makeVideoClip(square, 2, 1, 3)].map((c) => ({ ...c, fit: "contain" as const, trackId: m })) };
      out[name] = { project: p, exports: [{ w, h, fps: 30 }], note: "wide 0-2 then square 2-4, contain" };
    };
    two("e03-916", "9:16", 720, 1280);
    two("e03-169", "16:9", 1280, 720);
    two("e03-11", "1:1", 720, 720);
  }

  // E04: layers over a 60 s base; the top third of the frame stays clear so the frame codes can still be read
  {
    const a = asset("e04-60s-30.mp4"), g = asset("e04-green-6s.mp4"), pic = asset("e04-picture.png"), music = asset("e05-music-20s.m4a"), sfx = asset("e05-sfx.m4a");
    let p: Project = [a, g, pic, music, sfx].reduce((q, x) => addAsset(q, x), base("e04"));
    const m = mainTrack(p).id;
    const first = { ...makeVideoClip(a, 0, 0, 30), trackId: m, filter: { ...DEFAULT_FILTER, preset: "warm", ...FILTER_PRESETS.warm.values } } as VideoClip;
    const second = { ...makeVideoClip(a, 30, 30, 60), trackId: m, transition: { type: "fade", duration: 0.5 } } as VideoClip;
    p = { ...p, clips: [first, second] };
    const over = addTrack(p, "overlay");
    p = over.project;
    p = addClip(p, { ...makeVideoClip(g, 5, 0, 6), trackId: over.track.id, transform: { ...DEFAULT_TRANSFORM, y: 0.68, scale: 0.5 }, chroma: { color: "#00b140", tolerance: 0.3, softness: 0.1, spill: 0.5 } } as VideoClip);
    p = addClip(p, { ...makeImageClip(pic, 12, 8), transform: { ...DEFAULT_TRANSFORM, x: 0.3, y: 0.72, scale: 0.35 }, mask: { shape: "ellipse", x: 0.5, y: 0.5, w: 0.8, h: 0.8, feather: 0.1 }, keys: { x: [{ t: 0, v: 0.3 }, { t: 8, v: 0.7 }], opacity: [{ t: 0, v: 0.4 }, { t: 2, v: 1 }] } });
    p = addClip(p, textOn("ทดสอบตัวอักษรไทย ราคา 199 บาท", "caption", 2, 58, 0.86));
    p = addClip(p, { id: "p4_sticker", type: "sticker", emoji: "⭐", transform: { ...DEFAULT_TRANSFORM, x: 0.75, y: 0.55 }, size: 220, start: 22, duration: 6 });
    p = addClip(p, makeAudioClip(music, 0, { role: "music", loop: true, duration: 60, volume: 0.7, fadeIn: 1, fadeOut: 2 }));
    p = addClip(p, makeAudioClip(sfx, 40, { role: "sfx" }));
    out.e04 = { project: p, exports: [{ w: 540, h: 960, fps: 30 }], note: "layers; codes in the top third" };
  }

  // E05: five minutes for drift, with music looped under it and one sound effect
  {
    const a = asset("e05-300s-30.mp4"), music = asset("e05-music-20s.m4a"), sfx = asset("e05-sfx.m4a");
    let p: Project = [a, music, sfx].reduce((q, x) => addAsset(q, x), base("e05-drift"));
    p = appendToMain(p, a);
    p = addClip(p, makeAudioClip(music, 0, { role: "music", loop: true, duration: 300, volume: 0.8, fadeIn: 1, fadeOut: 2 }));
    p = addClip(p, makeAudioClip(sfx, 150, { role: "sfx" }));
    out["e05-drift"] = { project: p, exports: [{ w: 360, h: 640, fps: 30 }], note: "300 s, music loop from 0, sfx at 150" };
  }
  // E05: variable frame rate, a turned phone clip, a clip with no sound and a muted one, back to back
  {
    const vfr = asset("e05-vfr-10s.mp4"), rot = asset("e05-rotated-10s.mp4"), silent = asset("e05-silent-5s.mp4"), loud = asset("e02-15s-30.mp4");
    rot.width = 540; rot.height = 960; // as shown, after the turn
    let p: Project = [vfr, rot, silent, loud].reduce((q, x) => addAsset(q, x), base("e05-mixed"));
    p = appendToMain(p, vfr);
    p = appendToMain(p, rot);
    p = appendToMain(p, silent);
    p = appendToMain(p, loud);
    const last = main(p).at(-1)!;
    p = trimClip(p, last.id, "end", last.start + 4);
    p = updateClip(p, last.id, { muted: true });
    out["e05-mixed"] = { project: p, exports: [{ w: 360, h: 640, fps: 30 }], note: "vfr 0-10, rotated 10-20, silent 20-25, muted 25-29" };
  }

  // E07: big inputs, exported at 720 and 1080
  for (const name of ["e07-720", "e07-1080", "e07-4k"]) {
    const a = asset(name + ".mp4");
    out[name] = { project: appendToMain(addAsset(base(name), a), a), exports: [{ w: 720, h: 1280, fps: 30 }, { w: 1080, h: 1920, fps: 30 }], note: "5 s" };
  }
  // E08: the same footage tagged BT.601 and then BT.709, so colour reading can be compared where the file says what it is
  {
    const a = asset("e08-tag601.mp4"), b = asset("e08-tag709.mp4");
    let p = addAsset(addAsset(base("e08-tags"), a), b);
    p = appendToMain(p, a);
    p = appendToMain(p, b);
    out["e08-tags"] = { project: p, exports: [{ w: 360, h: 640, fps: 30 }], note: "601 tagged 0-3, 709 tagged 3-6" };
  }
  return out;
}
