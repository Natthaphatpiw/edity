"use client";

/** New versions of a finished clip: openings.ts builds the projects, this file draws the Lemon8 cover. */
import { addClip, createProject, makeImageClip, uid } from "@/lib/editor/ops";
import { ASPECT_SIZES, type MediaAsset, type Project } from "@/lib/editor/types";
import { textOn } from "./openings";

export { lemon8Project, linesOf, openingProject, retitled, sentences, splitTakes, takeProject, type Line } from "./openings";

function frameAt(url: string, sec: number): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => {
      v.currentTime = Math.max(0, Math.min(sec, (v.duration || 1) - 0.05));
    };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext("2d")!.drawImage(v, 0, 0);
      resolve(c);
    };
    v.onerror = () => reject(new Error("อ่านภาพจากคลิปไม่ได้"));
    v.src = url;
  });
}

/** the cover picture: a moment of the clip with the title on it (JPEG, 1080×1440) */
export async function lemon8Cover(clip: MediaAsset, title: string, atSec: number): Promise<Blob> {
  const [{ renderFrame }, { FONT_FAMILIES, ensureVideoFonts }, frame] = await Promise.all([import("@/lib/editor/render"), import("@/components/editor/fonts-client"), frameAt(clip.url, atSec)]);
  await ensureVideoFonts();
  const { w, h } = ASPECT_SIZES["3:4"];
  const still: MediaAsset = { id: uid("ast"), kind: "image", name: "cover", url: "", duration: 0, width: frame.width, height: frame.height, source: "upload" };
  let p: Project = { ...createProject("cover"), aspectRatio: "3:4", assets: [still] };
  p = addClip(p, { ...makeImageClip(still, 0, 2), trackId: p.tracks[0].id });
  if (title.trim()) p = addClip(p, { ...textOn(title.trim(), "editorial-title", 0, 2, 0.24), animationIn: undefined, animationOut: undefined });
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const scratch = Object.assign(document.createElement("canvas"), { width: w, height: h });
  renderFrame(canvas.getContext("2d")!, p, 1, { width: w, height: h, fonts: FONT_FAMILIES, scratch, sources: { video: () => null, image: () => ({ src: frame, w: frame.width, h: frame.height }) } });
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("ทำรูปปกไม่สำเร็จ"))), "image/jpeg", 0.92));
}
