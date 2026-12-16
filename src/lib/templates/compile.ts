"use client";

/** Templates in the browser: skeleton.ts builds the project, this file draws the placeholder cards and the cover. */
import { ASPECT_SIZES, type Project } from "@/lib/editor/types";
import type { TemplateSpec } from "@/lib/ai/template-spec";
import { compileTemplate as build } from "./skeleton";

export { emptySlots, fillSlot, motionKeys } from "./skeleton";

function pageFont() {
  return typeof document === "undefined" ? "sans-serif" : getComputedStyle(document.body).fontFamily || "sans-serif";
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  // Thai has no spaces between words, so break on spaces first, then by width
  const out: string[] = [];
  let line = "";
  for (const ch of Array.from(text)) {
    const next = line + ch;
    if (ctx.measureText(next).width > max && line) {
      const cut = line.lastIndexOf(" ");
      if (cut > 0) {
        out.push(line.slice(0, cut));
        line = line.slice(cut + 1) + ch;
      } else {
        out.push(line);
        line = ch;
      }
    } else line = next;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}

/** a quiet card: slot number, what to film, how */
export function drawPlaceholder(index: number, total: number, label: string, hint: string, aspect: Project["aspectRatio"]) {
  const { w: W, h: H } = ASPECT_SIZES[aspect];
  const w = Math.round(W / 2);
  const h = Math.round(H / 2);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const font = pageFont();
  ctx.fillStyle = index % 2 ? "#eef7d6" : "#e6f5ff";
  ctx.fillRect(0, 0, w, h);
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(22,25,29,0.28)";
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.setLineDash([]);
  ctx.fillStyle = "#16191d";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${Math.round(w * 0.3)}px ${font}`;
  ctx.fillText(String(index + 1), 48, h * 0.36);
  ctx.font = `500 ${Math.round(w * 0.045)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.55)";
  ctx.fillText(`ช่องที่ ${index + 1} จาก ${total}`, 50, h * 0.42);
  ctx.fillStyle = "#16191d";
  ctx.font = `600 ${Math.round(w * 0.075)}px ${font}`;
  let y = h * 0.52;
  for (const l of wrap(ctx, label, w - 100)) {
    ctx.fillText(l, 50, y);
    y += w * 0.095;
  }
  ctx.font = `400 ${Math.round(w * 0.05)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.7)";
  y += w * 0.02;
  for (const l of wrap(ctx, hint, w - 100)) {
    ctx.fillText(l, 50, y);
    y += w * 0.07;
  }
  ctx.font = `500 ${Math.round(w * 0.042)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.5)";
  ctx.fillText("แทนที่ด้วยคลิปของคุณใน Editor", 50, h - 56);
  return { url: c.toDataURL("image/jpeg", 0.86), width: w, height: h };
}

/** the template as a project, its empty slots drawn as cards that say what to film */
export const compileTemplate = (spec: TemplateSpec, name = spec.title) => build(spec, name, drawPlaceholder);

/** a plain cover for templates made without footage: title, length, the slot strip */
export function drawCover(spec: TemplateSpec) {
  const w = 540;
  const h = spec.aspectRatio === "3:4" ? 720 : 960;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const font = pageFont();
  ctx.fillStyle = "#e6f5ff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#16191d";
  ctx.font = `700 ${Math.round(w * 0.1)}px ${font}`;
  let y = h * 0.2;
  for (const l of wrap(ctx, spec.title, w - 96)) {
    ctx.fillText(l, 48, y);
    y += w * 0.125;
  }
  const total = spec.slots.reduce((s, x) => s + x.duration, 0);
  ctx.font = `500 ${Math.round(w * 0.045)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.6)";
  ctx.fillText(`${spec.slots.length} ช่อง ${Math.round(total)} วิ`, 50, y + 6);
  // slot strip, widths follow each slot's length
  const top = h * 0.62;
  const bh = h * 0.2;
  let x = 48;
  const span = w - 96;
  spec.slots.forEach((s, i) => {
    const bw = Math.max(14, (s.duration / Math.max(1, total)) * span - 6);
    ctx.fillStyle = i % 2 ? "#d6eea0" : "#ffffff";
    ctx.fillRect(x, top, bw, bh);
    ctx.strokeStyle = "rgba(22,25,29,0.75)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, top, bw, bh);
    if (bw > 26) {
      ctx.fillStyle = "#16191d";
      ctx.font = `600 ${Math.round(w * 0.04)}px ${font}`;
      ctx.fillText(String(i + 1), x + 8, top + w * 0.055);
    }
    x += bw + 6;
  });
  return c.toDataURL("image/jpeg", 0.88);
}
